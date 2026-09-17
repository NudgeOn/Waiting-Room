// SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {wizardHandler} from './local-wizard.mjs';
const token='t'.repeat(43),secret='fixture-password-secret';

test('installer capability boundary protects credentials and provisioning',async t=>{
  let calls=0,state={phase:'idle'};
  const server=http.createServer(wizardHandler({ui:'/nonexistent',token,existing:()=>false,readPassword:()=>secret,start:()=>{calls++;state={phase:'working'};},status:()=>state}));
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>{server.closeAllConnections();server.close();});
  function request(route,body={},headers={}){return new Promise((resolve,reject)=>{const req=http.request({hostname:'127.0.0.1',port:server.address().port,path:route,method:'POST',headers:{Host:'127.0.0.1:18771',Origin:'http://127.0.0.1:18771','Content-Type':'application/json','X-WR-Installer':token,...headers}},res=>{let data='';res.on('data',chunk=>data+=chunk);res.on('end',()=>resolve({status:res.statusCode,body:JSON.parse(data),headers:res.headers}));});req.on('error',reject);req.end(JSON.stringify(body));});}
  for(const headers of [{'X-WR-Installer':''},{'X-WR-Installer':'x'.repeat(43)},{'X-WR-Installer':'é'.repeat(43)},{Origin:'https://evil.example'},{Cookie:'a=b'},{Authorization:'Bearer bad'},{'Sec-Fetch-Site':'cross-site'}]){
    const out=await request('/installer/password',{},headers);assert.equal(out.status,403);assert.equal(JSON.stringify(out.body).includes(secret),false);
  }
  assert.equal((await request('/installer/start',{}, {Host:'evil.example'})).status,404);
  for(const route of ['/installer/status?token='+token,'/assets/../installation.json','/installer/%73tart'])assert.equal((await request(route)).status,404);
  const download=await request('/installer/password');assert.equal(download.body.password,secret);assert.equal(download.headers['cache-control'],'no-store');
  assert.equal((await request('/installer/start',{password:'short',totpEnabled:false})).status,400);
  assert.equal((await request('/installer/start',{password:secret,totpEnabled:false,command:'rm'})).status,400);
  assert.equal((await request('/installer/start',{password:'x'.repeat(3000),totpEnabled:false})).status,400);
  assert.equal(calls,0);
  assert.equal((await request('/installer/start',{password:secret,totpEnabled:false})).status,202);
  assert.equal((await request('/installer/start',{password:secret,totpEnabled:false})).status,409);assert.equal(calls,1);
  assert.equal(JSON.stringify((await request('/installer/status')).body).includes(secret),false);
});
