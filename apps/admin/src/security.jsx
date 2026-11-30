// SPDX-License-Identifier: Apache-2.0
import React,{useEffect,useRef,useState} from 'react';
import {controlAPI} from './control-api.js';
import {prepareAction} from './security-api.js';
import ReauthDialog from './reauth.jsx';
import AccountFields from './account-fields.jsx';

const roles = {
  viewer: {name:'조회자 (Viewer)', help:'대기열 설정과 운영 현황을 조회합니다.'},
  operator: {name:'운영자 (Operator)', help:'대기열 상태를 확인하고 입장을 운영합니다.'},
  admin: {name:'관리자 (Admin)', help:'계정과 보안 정책을 포함한 콘솔 전반을 관리합니다.'},
};

function UserEditor({user,lastAdmin,onAction}) {
  const [editing,setEditing]=useState(false);
  return <li><div className="member-row">
    <div><h4>{user.id}</h4><p>{roles[user.role]?.name || user.role} · {user.enabled?'활성':'비활성'} · TOTP {user.totpEnrolled?'등록됨':'미등록'}</p></div>
    <button type="button" className="secondary" aria-label={user.id+' 계정 관리'} aria-expanded={editing} onClick={()=>setEditing(!editing)}>{editing?'닫기':'관리'}</button>
  </div>{editing &&
  <form onSubmit={event=>{event.preventDefault();const data=new FormData(event.currentTarget);onAction({path:`/users/${user.id}`,method:'PATCH',target:user.id,action:'users.write',body:{role:data.get('role'),enabled:data.has('enabled')},etag:user.etag,label:`${user.id}의 역할과 활성 상태 변경. 이 사용자의 모든 세션을 종료합니다.`});}}>
    <label className="control-field"><span>{user.id} 역할</span><select aria-label={`${user.id} 역할`} name="role" defaultValue={user.role} disabled={lastAdmin}><option value="viewer">조회자 (Viewer)</option><option value="operator">운영자 (Operator)</option><option value="admin">관리자 (Admin)</option></select></label>
    <label className="check"><input type="checkbox" name="enabled" defaultChecked={user.enabled} disabled={lastAdmin}/>{user.id} 활성</label>
    <div className="control-actions"><button className="secondary" disabled={lastAdmin}>계정 변경</button>
    <button className="secondary" type="button" disabled={lastAdmin} onClick={()=>onAction({path:`/users/${user.id}/totp-reset`,method:'POST',target:user.id,action:'security.totp.reset',body:{},etag:user.etag,label:`${user.id}의 TOTP와 복구 코드를 삭제하고 모든 세션을 종료합니다. 다음 로그인에서 다시 등록해야 합니다.`})}>TOTP 초기화</button>
    <button className="secondary" type="button" disabled={lastAdmin} onClick={()=>onAction({path:`/users/${user.id}`,method:'DELETE',target:user.id,action:'users.write',etag:user.etag,label:`${user.id} 삭제. 비밀번호·TOTP·세션은 제거하며 감사 이력용 ID는 다시 사용할 수 없습니다.`})}>계정 삭제</button></div>
    {lastAdmin?<p className="control-help">마지막 활성 Admin입니다. 다른 Admin을 먼저 추가하세요.</p>:null}
  </form>}</li>;
}
function CreateAccount({policy,request,onAction,onCancel}) {
  const [role,setRole]=useState('viewer');
  const title=useRef(null);
  useEffect(()=>{title.current?.focus();},[]);
  function submit(event) {
    event.preventDefault();
    const data=new FormData(event.currentTarget);
    const id=data.get('id');
    onAction({path:'/users',method:'POST',target:id,action:'users.write',
      body:{id,role,password:data.get('password')},label:`${id} 계정에 ${roles[role].name} 권한을 부여합니다. 현재 로그인한 관리자의 비밀번호로 확인하세요.`});
  }
  return <section className="control-card" aria-labelledby="create-account">
    <h3 id="create-account" tabIndex={-1} ref={title}>회원 추가</h3>
    <form className="account-team" onSubmit={submit}>
      <fieldset disabled={!policy||Boolean(request)}>
        <legend className="sr-only">새 계정</legend>
        <AccountFields team locked={Boolean(request)}/>
        <div className="account-field account-role">
          <label htmlFor="new-user-role">새 사용자 역할</label>
          <select id="new-user-role" name="role" value={role} onChange={event=>setRole(event.target.value)} aria-describedby="new-role-hint">
            {Object.entries(roles).map(([value,option])=><option key={value} value={value}>{option.name}</option>)}
          </select>
          <small id="new-role-hint">{roles[role].help}</small>
        </div>
        <p className="account-next">다음 단계에서 현재 관리자의 비밀번호로 확인합니다.{policy?.data.enabled?' 새 사용자는 첫 로그인 때 인증 앱을 연결합니다.':''}</p>
        <div className="control-actions"><button className="primary">계정 만들기</button><button type="button" className="secondary" onClick={onCancel}>취소</button></div>
      </fieldset>
    </form>
  </section>;
}

export default function Security({session,csrf,onBack,onEnrollment,onSessionChanged}) {
  const [users,setUsers]=useState(null),[policy,setPolicy]=useState(null),[request,setRequest]=useState(null),[error,setError]=useState(''),[notice,setNotice]=useState('');
  const [adding,setAdding]=useState(false);
  const addButton=useRef(null),returnToList=useRef(false);
  function closeCreate(){returnToList.current=true;setAdding(false);}
  useEffect(()=>{if(!adding && returnToList.current){addButton.current?.focus();returnToList.current=false;}},[adding]);
  const heading=useRef(null),mounted=useRef(true);
  async function refresh(){setError('');try{const [u,p]=await Promise.all([controlAPI('/users'),controlAPI('/security/totp')]);if(mounted.current){setUsers(u.data.users);setPolicy(p);}}catch(e){if(mounted.current)setError(e.message);}}
  useEffect(()=>{mounted.current=true;heading.current?.focus();refresh();return()=>{mounted.current=false;};},[]);
  function action(input){setError('');setNotice('');setRequest(prepareAction(input));}
  async function complete(out){const enrollment=request.path.endsWith('/enrollment');
    const created=request.path==='/users'&&request.method==='POST'?request.target:null;
    if(created)closeCreate();
    setRequest(null);if(enrollment){onEnrollment(out.data);return;}
    try{await onSessionChanged(out.csrf||csrf);
      if(mounted.current){setNotice(created?`${created} 계정을 만들었습니다. 이 ID와 설정한 비밀번호로 로그인할 수 있습니다.`:'변경을 완료했습니다. 계정 변경 대상과 정책 변경 전 세션은 다시 로그인해야 합니다.');await refresh();}
    }catch(e){if(mounted.current)setError(e.message);}
  }
  const enabledAdmins=users?.filter(user=>user.role==='admin'&&user.enabled).length;
  return <div className="control-workspace"><div className="control-toolbar"><h2 tabIndex={-1} ref={heading}>사용자 · 보안 설정</h2><button className="text-button" disabled={Boolean(request)} onClick={onBack}>대시보드로</button></div>
    {error?<p className="error" role="alert">{error} <button type="button" className="text-button" onClick={refresh}>다시 불러오기</button></p>:null}{notice?<p className="control-success" role="status">{notice}</p>:null}
    {adding?<CreateAccount policy={policy} request={request} onAction={action} onCancel={closeCreate}/>:<>
    <section className="control-card" aria-labelledby="member-list-title">
      <div className="member-toolbar">
        <h3 id="member-list-title">회원 목록{users && <span className="member-count">{users.length}명</span>}</h3>
        <button className="primary" ref={addButton} disabled={!policy} onClick={()=>{setNotice('');setAdding(true);}}>회원 추가</button>
      </div>
      <p className="control-meta">현재 로그인한 계정은 {session.userId}입니다.</p>
      {users ? <ul className="user-list">{users.map(user=><UserEditor key={`${user.id}:${user.revision}`} user={user} lastAdmin={user.role==='admin'&&user.enabled&&enabledAdmins===1} onAction={action}/>)}</ul>
        : !error && <p role="status">회원 목록을 불러오는 중…</p>}
      <button className="text-button" onClick={refresh}>최신 계정 불러오기</button>
    </section>
    <section className="control-card"><h3>TOTP 정책</h3>{policy?<><p>설치 전체: <strong>{policy.data.enabled?'ON':'OFF'}</strong> · {policy.data.mode==='forced_on'?'항상 사용':'관리자가 변경 가능'} · 설정 버전 {policy.data.version}</p><p className="control-help">변경은 현재 Admin 재인증이 필요합니다. 현재 Admin 세션만 교체하고 다른 모든 세션은 종료합니다. 응답을 받지 못했다면 다시 로그인해 정책을 확인하세요.</p>
    {!policy.data.enabled&&!policy.data.enrolled?<button className="primary" onClick={()=>action({path:'/security/totp/enrollment',method:'POST',target:'totp-enrollment',action:'security.totp.write',body:{},etag:policy.etag,label:'현재 Admin의 TOTP 등록 준비. 등록 완료 후 별도로 전역 ON을 실행합니다.'})}>ON 전 현재 Admin TOTP 등록</button>:<button className="secondary" disabled={policy.data.mode==='forced_on'} onClick={()=>action({path:'/security/totp',method:'PUT',target:'totp',action:'security.totp.write',body:{enabled:!policy.data.enabled},etag:policy.etag,label:`설치 전체 TOTP ${policy.data.enabled?'OFF':'ON'} 전환. 다른 모든 세션이 종료됩니다.`})}>TOTP {policy.data.enabled?'OFF로 변경':'ON으로 변경'}</button>}
    {policy.data.mode==='forced_on'?<p>설치 정책으로 ON이 고정되어 있습니다.</p>:null}</>:<p role="status">정책 확인 중…</p>}</section>
    </>}
    {request?<ReauthDialog key={request.key} request={request} csrf={csrf} requireTOTP={policy?.data.enabled||request.target==='totp'} onCancel={()=>setRequest(null)} onComplete={complete}/>:null}
  </div>;
}
