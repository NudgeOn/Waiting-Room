// SPDX-License-Identifier: Apache-2.0
import React,{useEffect,useRef,useState} from 'react';
import Brand from './brand.jsx';
import {Field} from './forms.jsx';
import {clearFragmentSecret,readFragmentSecret,generateDatabasePassword,downloadDatabasePassword} from './install-secrets.js';
import './setup.css';

export default function Install(){
  const [token,setToken]=useState(()=>readFragmentSecret('token')),[state,setState]=useState(null),[password,setPassword]=useState(''),[confirm,setConfirm]=useState(''),[show,setShow]=useState(false),[totp,setTOTP]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[note,setNote]=useState('');
  const lock=useRef(false);
  useEffect(clearFragmentSecret,[]);
  async function request(action,body={}){
    const response=await fetch('/installer/'+action,{method:'POST',headers:{'Content-Type':'application/json','X-WR-Installer':token},body:JSON.stringify(body),credentials:'omit',cache:'no-store',redirect:'error'});
    const out=await response.json();if(!response.ok)throw Error(out.error||'요청을 완료하지 못했습니다.');return out;
  }
  useEffect(()=>{if(!token)return;let live=true,timer;async function refresh(){try{const out=await request('status');if(live){setState(out);if(out.phase==='working')timer=setTimeout(refresh,2000);}}catch(e){if(live)setError(e.message);}}void refresh();return()=>{live=false;clearTimeout(timer);};},[token,busy]);
  async function perform(fn){if(lock.current)return;lock.current=true;setBusy(true);setError('');try{await fn();}catch(e){setError(e.message);}finally{setBusy(false);lock.current=false;}}
  const working=busy||state?.phase==='working';
  return <div className="shell setup-shell"><header><span className="wordmark"><Brand/></span><span>로컬 설치</span></header><main><section className="form-surface setup-wizard install-wizard"><p className="setup-eyebrow">처음부터 함께 설정해요</p><h1>Waiting Room 설치</h1><p>데이터베이스를 준비하고, 내 관리자 계정을 만들어 시작하세요.</p>
    <ol className="setup-steps" aria-label="설치 순서">{['PG 비밀번호','서버 준비','관리자 계정 · OTP'].map((label,i)=><li key={label} aria-current={i===(state?.phase==='ready'||state?.phase==='complete'?2:working?1:0)?'step':undefined}><span>{i+1}</span>{label}</li>)}</ol>
    {!token?<><p>터미널에 표시된 전용 설치 주소로 접속하세요. 주소를 다시 열면 이어서 설정할 수 있습니다.</p><form onSubmit={e=>{e.preventDefault();const value=new FormData(e.currentTarget).get('token');setToken(value);}}><Field label="설치 접근 키" name="token" type="password" autoComplete="off" pattern="[A-Za-z0-9_-]{43}" minLength={43} maxLength={43}/><button className="primary">설치 열기</button></form></>:!state?<p role="status">기존 설치를 확인하고 있습니다…</p>:<>
      {state.existing?<><h2>PostgreSQL 비밀번호</h2><p>이 컴퓨터에 저장된 PG 비밀번호를 사용합니다. 아래 버튼으로 안전한 곳에 보관하세요.</p><button className="secondary" disabled={working} onClick={()=>perform(async()=>{const out=await request('password');downloadDatabasePassword(out.password);setNote('PG 비밀번호 파일을 다운로드했습니다. 안전한 곳에 보관하세요.');})}>현재 PG 비밀번호 다운로드</button></>:<form onSubmit={e=>{e.preventDefault();void perform(async()=>{if(password!==confirm)throw Error('PG 비밀번호가 일치하지 않습니다.');await request('start',{password,totpEnabled:totp});setPassword('');setConfirm('');});}}><fieldset disabled={working}>
        <h2>PostgreSQL 비밀번호</h2><p>직접 정하거나 자동 생성하세요. 관리자 로그인 비밀번호는 다음 단계에서 별도로 설정합니다.</p>
        <Field label="PG 비밀번호" name="pgPassword" type={show?'text':'password'} autoComplete="new-password" minLength={16} maxLength={128} pattern="[!-~]{16,128}" value={password} onChange={e=>{setPassword(e.target.value);setConfirm('');setNote('');}}/>
        <p className="hint">공백 없이 영문·숫자·기호 16~128자를 입력하세요.</p>
        <Field label="PG 비밀번호 확인" name="pgPasswordConfirm" type={show?'text':'password'} autoComplete="new-password" minLength={16} maxLength={128} value={confirm} onChange={e=>setConfirm(e.target.value)}/>
        <label className="check"><input type="checkbox" checked={show} onChange={e=>setShow(e.target.checked)}/>비밀번호 표시</label>
        <div className="setup-actions"><button type="button" className="secondary" onClick={()=>{const value=generateDatabasePassword();setPassword(value);setConfirm(value);setNote('64자리 PG 비밀번호를 생성했습니다. 다운로드해서 보관하세요.');}}>비밀번호 자동 생성</button><button type="button" className="secondary" disabled={!/^[!-~]{16,128}$/.test(password)} onClick={()=>{downloadDatabasePassword(password);setNote('PG 비밀번호 파일을 다운로드했습니다. 안전한 곳에 보관하세요.');}}>PG 비밀번호 다운로드</button></div>
        <h3>관리자 OTP (선택)</h3><label className="check"><input type="checkbox" checked={totp} onChange={e=>setTOTP(e.target.checked)}/>인증 앱으로 2단계 인증 사용</label><p className="hint">사용하면 계정을 만든 후 QR 코드를 등록합니다. 관리자 설정 단계에서 다시 선택할 수 있습니다.</p>
        <button className="primary" type="submit">설치 시작</button>
      </fieldset></form>}
      {state.existing&&!['ready','complete'].includes(state.phase)?<div className="setup-actions"><button className="primary" disabled={working} onClick={()=>perform(async()=>{await request('start',{totpEnabled:totp});})}>기존 설치에서 계속</button></div>:null}
      {state.message?<div className="setup-result" role="status"><strong>{state.phase==='working'?'서버 준비 중':state.phase==='ready'?'관리자 등록 준비 완료':state.phase==='error'?'설치 확인 필요':'설치 상태'}</strong><p>{state.message}</p></div>:null}
      {state.setupURL?<><a className="primary install-link" href={state.setupURL}>관리자 계정 만들기 · OTP 설정</a><p className="hint">이 컴퓨터의 HTTPS 설정 화면으로 이동합니다. 로컬 인증서 안내가 나타날 수 있습니다. 터미널은 설정이 끝날 때까지 열어 두세요.</p><button className="text-button" disabled={working} onClick={()=>perform(async()=>{await request('start',{totpEnabled:totp});})}>설치 연결 다시 준비</button></>:null}
      {state.loginURL?<a className="primary install-link" href={state.loginURL}>관리자 로그인</a>:null}
    </>}
    {note?<p role="status" className="hint">{note}</p>:null}{error?<p role="alert" className="error">{error}</p>:null}
    </section></main><footer>이 컴퓨터에서만 설치를 진행합니다.</footer></div>;
}
