// SPDX-License-Identifier: Apache-2.0
import React,{useEffect,useState} from 'react';
import {api,provisioningURI,USER_PATTERN,RECOVERY_PATTERN} from './api.js';
import AccountFields from './account-fields.jsx';
import {controlAPI} from './control-api.js';
import {downloadSecret} from './install-secrets.js';

export function Field({label,name,type='text',...props}){return <label className="field"><span>{label}</span><input name={name} type={type} required {...props}/></label>;}
export function Submit({busy,children}){return <button className="primary" disabled={busy}>{busy?'처리 중…':children}</button>;}
export function Login({setup,info,perform,accept,error}) {
  return <><h2>{setup?'첫 관리자 만들기':'관리자 로그인'}</h2><p className="intro">{setup?(info.persistent?'이 Docker 설치의 첫 관리자를 만듭니다. 계정은 재시작 후에도 유지됩니다.':'격리된 로컬 실험입니다. 종료하면 계정이 삭제됩니다.'):'설치 시 만든 계정으로 로그인하세요.'}</p>
    {!setup && info.persistent && <p className="hint">첫 설치라면 설치 디렉터리를 지정해 <code>wrctl setup</code>을 실행하고, 터미널에 표시된 주소에서 첫 관리자를 등록하세요.</p>}
    <form className={setup?'account-entry':undefined} onSubmit={e=>{e.preventDefault();const form=e.currentTarget;const values=new FormData(form);perform(async()=>{const out=await api(setup?'/bootstrap':'/auth/login',{body:{username:values.get('username'),password:values.get('password')},installToken:setup?values.get('installToken'):undefined});form.reset();accept(out,values.get('username'));});}}>
      {setup?<Field label="설치 토큰" name="installToken" type="password" autoComplete="off" minLength={43} maxLength={43}/>:null}
      {setup?<AccountFields/>:<>
        <Field label="사용자 이름" name="username" placeholder="예: admin" autoComplete="username" pattern={USER_PATTERN} maxLength={128}/>
        <Field label="비밀번호" name="password" type="password" placeholder="비밀번호를 입력하세요" autoComplete="current-password" minLength={1} maxLength={1024}/>
      </>}
      {setup?<p className="account-next">{info.totpEnabled?'계정을 만든 뒤 인증 앱을 연결합니다.':'계정을 만든 뒤 비밀번호로 로그인할 수 있습니다.'}</p>:null}
      {error?<p role="alert" className="error">{error}</p>:null}
      <Submit busy={info.busy}>{setup?'관리자 만들기':'로그인'}</Submit>
    </form>{!setup?<p className="hint">TOTP가 켜져 있으면 다음 단계에서 인증합니다.</p>:null}</>;
}
export function Factor({pending,perform,accept,back,busy}){
  const [recovery,setRecovery]=useState(false);
  return <><h2>{recovery?'복구 코드 로그인':'인증 코드 확인'}</h2><p className="intro">{recovery?'보관한 미사용 복구 코드를 입력하세요.':'인증 앱에 표시된 6자리 코드를 입력하세요.'}</p><form key={recovery?'recovery':'otp'} onSubmit={e=>{e.preventDefault();const form=e.currentTarget;const code=new FormData(form).get('code');perform(async()=>{const out=await api(recovery?'/auth/totp/recover':'/auth/totp/verify',{proof:pending.challengeToken,body:recovery?{recoveryCode:code}:{code}});form.reset();accept(out);});}}>
    <Field label={recovery?'복구 코드':'인증 코드'} name="code" autoComplete={recovery?'off':'one-time-code'} inputMode={recovery?'text':'numeric'} pattern={recovery?RECOVERY_PATTERN:'[0-9]{6}'} maxLength={recovery?43:6}/><Submit busy={busy}>확인</Submit></form>
    <button className="text-button" disabled={busy} onClick={()=>setRecovery(v=>!v)}>{recovery?'인증 코드 사용':'복구 코드 사용'}</button><button className="text-button" disabled={busy} onClick={back}>로그인부터 다시 시작</button></>;
}
export function Enrollment({pending,account,perform,accept,back,busy,csrf}){
  async function enrollmentRequest(verify,body){if(pending.policyEnrollment){return (await controlAPI('/security/totp/enrollment/'+(verify?'verify':'start'),{method:'POST',csrf,body:{challengeToken:pending.challengeToken,...body}})).data;}return api('/auth/totp/enroll'+(verify?'/verify':''),{proof:pending.challengeToken,body});}
  const [setup,setSetup]=useState(null),[qr,setQR]=useState('');
  // Only CPU-local QR rendering is an effect; Begin/Complete remain user actions.
  useEffect(()=>{let live=true;if(setup){import('qrcode').then(m=>(m.default??m).toDataURL(provisioningURI(setup.secret,account),{width:216,margin:2})).then(url=>{if(live)setQR(url);}).catch(()=>{if(live)setQR('');});}return()=>{live=false;};},[setup,account]);
  return <><h2>TOTP 등록</h2><p className="intro">인증 앱에 등록한 뒤 6자리 코드로 확인하세요.</p>{!setup?<button className="primary" disabled={busy} onClick={()=>perform(async()=>setSetup(await enrollmentRequest(false,{})))}>등록 키 만들기</button>:<>
    {qr?<img className="qr" src={qr} width="216" height="216" alt="인증 앱에 등록할 QR 코드"/>:null}
    <label className="field"><span>수동 등록 키</span><input className="manual-key" readOnly value={setup.secret} aria-label="수동 등록 키" autoComplete="off"/></label>
    <p className="hint">키와 QR은 이 브라우저에서만 표시됩니다. 등록 토큰은 5분 후 만료됩니다.</p>
    <form onSubmit={e=>{e.preventDefault();const form=e.currentTarget;const code=new FormData(form).get('code');perform(async()=>{const out=await enrollmentRequest(true,{code});form.reset();setSetup(null);setQR('');accept(out);});}}><Field label="인증 코드" name="code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="one-time-code"/><Submit busy={busy}>등록 완료</Submit></form>
  </>}<button className="text-button" disabled={busy} onClick={back}>{pending.policyEnrollment?'사용자 · 보안 설정으로 돌아가기':'로그인부터 다시 시작'}</button></>;
}
export function RecoveryCodes({codes,onDone}){
  const [saved,setSaved]=useState(false);
  return <><h2>복구 코드를 보관하세요</h2><p className="intro">다시 표시되지 않습니다. 각 코드는 한 번만 사용할 수 있습니다.</p><ol className="recovery-codes">{codes.map(code=><li key={code}><code>{code}</code></li>)}</ol><button className="secondary" onClick={()=>downloadSecret('waiting-room-recovery-codes.txt',codes.join('\n')+'\n')}>복구 코드 다운로드</button><label className="check"><input type="checkbox" checked={saved} onChange={e=>setSaved(e.target.checked)}/>안전한 곳에 코드를 보관했습니다.</label><button className="primary" disabled={!saved} onClick={onDone}>계속</button></>;
}
const capabilityLabels = {
  'dashboard.read':'대시보드 조회', 'config.read':'대기열 설정 조회', 'config.write':'대기열 설정 변경',
  'runtime.read':'운영 상태 조회', 'runtime.operate':'입장 운영', 'runtime.instant_off':'보호 바로 끄기',
  'runtime.new_epoch':'전체 대기열 초기화', 'events.read':'예약 조회', 'events.write':'예약 관리',
  'lab.read':'트래픽 테스트 결과 조회', 'lab.run':'트래픽 테스트 실행', 'users.read':'계정 조회',
  'users.write':'계정 관리', 'security.read':'보안 설정 조회', 'security.totp.write':'인증 정책 관리',
  'security.totp.reset':'인증 앱 초기화', 'security.keys.rotate':'보안 키 교체', 'audit.read':'변경 기록 조회',
  'install.read':'설치 정보 조회',
};
export function Session({session,csrf,perform,logout,openControl}){
  return <><h2>관리자 세션</h2><p className="intro">서버에서 확인한 현재 인증 상태입니다.</p><dl className="session"><dt>사용자</dt><dd>{session.userId}</dd><dt>역할</dt><dd>{session.role}</dd><dt>MFA 인증</dt><dd>{session.mfaVerified?'완료':'TOTP OFF'}</dd><dt>세션 만료</dt><dd>{new Date(session.idleExpiresAt).toLocaleString('ko-KR')}</dd></dl>
    <p className="notice">대기열 설정을 저장한 뒤 ‘서비스에 적용’을 진행해 주세요. 운영 화면에서 적용 결과를 확인할 수 있어요.</p>
    {openControl?<button className="secondary" onClick={openControl}>대기열 관리</button>:null}
    <details><summary>계정 권한 확인</summary><ul className="capabilities">{session.capabilities.map(c=><li key={c.action}>{capabilityLabels[c.action]??c.action}{c.requiresReauthentication?' · 재인증 필요':''}</li>)}</ul></details>
    {csrf?<button className="primary" onClick={()=>perform(logout)}>로그아웃</button>:<p className="notice">이 탭에는 로그아웃 검증 정보가 없습니다. 로그인한 탭에서 로그아웃하세요. 이미 만료됐다면 아래 버튼으로 쿠키를 정리할 수 있습니다.</p>}
    {!csrf?<button className="text-button" onClick={()=>perform(logout)}>만료 세션 정리</button>:null}</>;
}
