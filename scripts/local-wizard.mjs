// SPDX-License-Identifier: Apache-2.0
// Operator-started, capability-protected loopback installer. Never exposed by Control.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import net from 'node:net';
import crypto from 'node:crypto';
import {spawn} from 'node:child_process';
import {readCredential,validOwnerPassword} from './local-credentials.mjs';

const origin='http://127.0.0.1:18771';
function json(res,status,value){res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(value));}
async function body(req){let raw='';for await(const chunk of req){raw+=chunk;if(Buffer.byteLength(raw)>2048)throw Error('body');}return JSON.parse(raw);}
export function wizardHandler({ui,token,existing,readPassword,start,status}){
  return async(req,res)=>{
    res.setHeader('Cache-Control','no-store');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
    if(req.socket.remoteAddress!=='127.0.0.1'||req.headers.host!=='127.0.0.1:18771'||!/^\/(?:install|assets\/[a-zA-Z0-9_.-]+|installer\/(?:status|password|start))$/.test(req.url??'')){json(res,404,{error:'페이지를 찾을 수 없습니다.'});return;}
    if(req.url.startsWith('/installer/')){
      const supplied=req.headers['x-wr-installer'];
      if(req.method!=='POST'||req.headers.origin!==origin||typeof supplied!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(supplied)||supplied.length!==token.length||!crypto.timingSafeEqual(Buffer.from(supplied),Buffer.from(token))||req.headers['content-type']!=='application/json'||req.headers.cookie||req.headers.authorization||req.headers['content-encoding']||(req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='same-origin')){json(res,403,{error:'터미널에 표시된 설치 주소로 다시 접속하세요.'});return;}
      try{
        const input=await body(req);
        if(!input||Array.isArray(input)||typeof input!=='object')throw Error('body');
        if(req.url==='/installer/status'&&Object.keys(input).length===0){json(res,200,{...status(),existing:existing()});return;}
        if(req.url==='/installer/password'&&Object.keys(input).length===0){json(res,200,{password:readPassword()});return;}
        if(req.url==='/installer/start'&&Object.keys(input).every(k=>['password','totpEnabled'].includes(k))&&typeof input.totpEnabled==='boolean'&&(existing()?input.password===undefined:validOwnerPassword(input.password))){
          if(status().phase==='working'){json(res,409,{error:'설치가 진행 중입니다.'});return;}
          start(input);json(res,202,{ok:true});return;
        }
        json(res,400,{error:'설치 입력을 확인하세요.'});
      }catch{json(res,400,{error:'설치 정보를 읽을 수 없습니다. 기존 파일과 실행 상태를 확인하세요.'});}
      return;
    }
    if(req.method!=='GET'){json(res,405,{error:'지원하지 않는 요청입니다.'});return;}
    try{const file=req.url==='/install'?'index.html':req.url.slice(1),data=fs.readFileSync(path.join(ui,file));res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':file.endsWith('.png')?'image/png':file.endsWith('.svg')?'image/svg+xml':'text/html; charset=utf-8');res.end(data);}catch{json(res,404,{error:'먼저 node scripts/local-beta.mjs build를 실행하세요.'});}
  };
}
export async function startLocalWizard({root,project,secretBase}){
  const token=crypto.randomBytes(32).toString('base64url'),ui=path.join(root,'build/admin-ui');
  if(!fs.existsSync(path.join(ui,'index.html')))throw Error('Run node scripts/local-beta.mjs build before wizard.');
  const compose=['compose','-p',project,'-f','deploy/compose/local-beta.yaml'];
  const children=new Set(),sockets=new Set();let closed=false,tunnel,state={phase:'idle',message:''};
  function stopChild(child){try{if(process.platform==='win32')child.kill('SIGTERM');else process.kill(-child.pid,'SIGTERM');}catch{}}
  function run(bin,args,input){return new Promise((resolve,reject)=>{
    if(closed){reject(Error('closed'));return;}
    const child=spawn(bin,args,{cwd:root,env:process.env,detached:process.platform!=='win32',stdio:['pipe','pipe','pipe']});children.add(child);let output='',overflow=false;
    const timer=setTimeout(()=>stopChild(child),3800000);timer.unref();
    child.stdout.on('data',chunk=>{if(output.length+chunk.length>1024*1024)overflow=true;else output+=chunk;});
    child.stderr.resume();child.stdin.on('error',()=>{});child.on('error',()=>{clearTimeout(timer);children.delete(child);reject(Error('command'));});
    child.on('exit',code=>{clearTimeout(timer);children.delete(child);code===0&&!overflow?resolve(output.trim()):reject(Error('command'));});child.stdin.end(input);
  });}
  const command=(...args)=>run(process.execPath,['scripts/local-beta.mjs',...args]);
  async function openTunnel(){
    if(tunnel)return;
    const server=net.createServer(socket=>{
      if(sockets.size>=16){socket.destroy();return;}sockets.add(socket);socket.setTimeout(90000,()=>socket.destroy());
      const child=spawn('docker',[...compose,'exec','-T','control','/wr-control','tunnel'],{cwd:root,detached:process.platform!=='win32',stdio:['pipe','pipe','ignore']});children.add(child);
      socket.pipe(child.stdin);child.stdout.pipe(socket);child.stdin.on('error',()=>socket.destroy());child.stdout.on('error',()=>socket.destroy());child.on('error',()=>socket.destroy());
      child.on('exit',()=>{children.delete(child);socket.destroy();});socket.on('error',()=>{});socket.on('close',()=>{sockets.delete(socket);stopChild(child);});
    });
    await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(19444,'127.0.0.1',resolve);});tunnel=server;
  }
  function start(input){
    state={phase:'working',message:'현재 소스로 설치 파일을 준비하고 있습니다. 잠시 기다려 주세요.'};
    void(async()=>{
      try{
        await command('build');
        state={phase:'working',message:'PostgreSQL과 대기열 저장소를 준비하고 있습니다.'};
        await run(process.execPath,['scripts/local-beta.mjs','init',input.totpEnabled?'on':'off',...(input.password===undefined?[]:['--password-stdin'])],input.password);input.password=undefined;
        state={phase:'working',message:'서버를 시작하고 상태를 확인하고 있습니다. 기존 대기열 복구 중에는 시간이 걸릴 수 있습니다.'};
        await command('up');
        const check=JSON.parse(await run('docker',[...compose,'exec','-T','control','/wr-control','setup-status']));
        if(check.completed){state={phase:'complete',message:'이미 관리자 계정이 있습니다. 기존 계정으로 로그인하세요.',loginURL:'https://127.0.0.1:19443/auth/login'};return;}
        await openTunnel(); // Bind before rotating the one-time setup token.
        await command('bootstrap');const installToken=await command('token');
        if(!/^[A-Za-z0-9_-]{43}$/.test(installToken))throw Error('token');
        state={phase:'ready',message:'서버 준비가 완료되었습니다. 관리자 계정을 만들고 OTP 사용 여부를 선택하세요.',setupURL:'https://127.0.0.1:19444/setup#installToken='+installToken};
      }catch{state={phase:'error',message:'설치를 완료하지 못했습니다. Docker 실행 상태와 19444 포트를 확인한 뒤 다시 시도하세요. 기존 데이터와 비밀번호는 유지됩니다.'};}
      finally{input.password=undefined;}
    })();
  }
  const server=http.createServer(wizardHandler({ui,token,existing:()=>fs.existsSync(path.join(secretBase,'secrets','owner-password')),readPassword:()=>readCredential(secretBase,'owner-password'),start,status:()=>state}));
  server.requestTimeout=10000;server.headersTimeout=10000;server.maxConnections=32;
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(18771,'127.0.0.1',resolve);});
  console.log('Local installation wizard (private operator link): '+origin+'/install#token='+token);
  console.log('Keep this terminal open through administrator registration. Ctrl-C closes local installer access.');
  const close=()=>{closed=true;server.closeAllConnections();server.close();tunnel?.close();for(const socket of sockets)socket.destroy();for(const child of children)stopChild(child);};
  process.once('SIGINT',close);process.once('SIGTERM',close);
  return {close};
}
