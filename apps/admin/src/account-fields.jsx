// SPDX-License-Identifier: Apache-2.0
import React, {useEffect, useId, useState} from 'react';
import {USER_PATTERN} from './api.js';
import './account-fields.css';

const validID = new RegExp('^' + USER_PATTERN + '$');
const idHint = '영문, 숫자, 밑줄(_), 하이픈(-)만 사용하세요.';

export default function AccountFields({team = false, confirm = false, locked = false}) {
  const prefix = useId();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [visible, setVisible] = useState(false);
  const [confirmTouched, setConfirmTouched] = useState(false);
  useEffect(()=>{ if(locked) setVisible(false); }, [locked]);
  const badID = Boolean(username) && !validID.test(username);
  const length = Array.from(password).length;
  const tooLong = new TextEncoder().encode(password).length > 1024;
  const passwordError = tooLong ? '비밀번호를 더 짧게 입력하세요. 최대 1,024바이트까지 사용할 수 있습니다.'
    : length && length < 15 ? '비밀번호를 15자 이상 입력하세요.' : '';
  const mismatch = Boolean(confirmation) && password !== confirmation;
  const showMismatch = confirmTouched && mismatch;
  return <div className="account-fields">
    <div className="account-field">
      <label htmlFor={prefix+'-id'}>{team ? '새 사용자 ID' : '사용자 이름'}</label>
      <input id={prefix+'-id'} name={team ? 'id' : 'username'} autoComplete={team ? 'off' : 'username'}
        autoCapitalize="none" spellCheck={false} placeholder="예: queue_admin" required maxLength={128}
        pattern={USER_PATTERN} value={username} onChange={e=>setUsername(e.target.value)}
        aria-invalid={badID || undefined} aria-describedby={prefix+'-id-hint'} />
      <small id={prefix+'-id-hint'} className={badID ? 'account-error' : ''}>{idHint}</small>
    </div>
    <div className="account-field">
      <label htmlFor={prefix+'-pass'}>{team ? '새 사용자 비밀번호' : '비밀번호'}</label>
      <div className="account-secret">
        <input id={prefix+'-pass'} type={visible && !locked ? 'text' : 'password'} name="password"
          autoComplete="new-password" spellCheck={false} required value={password}
          onChange={e=>setPassword(e.target.value)} ref={node=>{node?.setCustomValidity(passwordError);}}
          aria-invalid={tooLong || undefined} aria-describedby={prefix+'-pass-hint'} />
        <button type="button" aria-label="비밀번호 표시" aria-pressed={visible && !locked}
          aria-controls={prefix+'-pass'} onClick={()=>setVisible(!visible)}>{visible && !locked ? '숨기기' : '보기'}</button>
      </div>
      <small id={prefix+'-pass-hint'} className={tooLong ? 'account-error' : length >= 15 ? 'account-met' : ''}>
        {tooLong ? passwordError : length >= 15 ? '✓ 15자 이상 입력했습니다.' : length ? `15자 이상 입력하세요. 현재 ${length}자` : '15자 이상 입력하세요.'}
      </small>
    </div>
    {confirm && <div className="account-field">
      <label htmlFor={prefix+'-confirm'}>비밀번호 확인</label>
      <input id={prefix+'-confirm'} type="password" name="passwordConfirm" autoComplete="new-password" required
        value={confirmation} onChange={e=>setConfirmation(e.target.value)} onBlur={()=>setConfirmTouched(true)}
        onInvalid={()=>setConfirmTouched(true)} ref={node=>{node?.setCustomValidity(mismatch ? '관리자 비밀번호가 일치하지 않습니다.' : '');}}
        aria-invalid={showMismatch || undefined} aria-describedby={showMismatch ? prefix+'-mismatch' : undefined}/>
      {showMismatch && <small id={prefix+'-mismatch'} role="alert" className="account-error">관리자 비밀번호가 일치하지 않습니다.</small>}
    </div>}
  </div>;
}
