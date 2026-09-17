// SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {prepareCredentials,readCredential,validOwnerPassword} from './local-credentials.mjs';

test('custom PG credential survives retries; runtime stays generated and private',t=>{
  const base=fs.mkdtempSync(path.join(os.tmpdir(),'wr-credentials-'));t.after(()=>fs.rmSync(base,{recursive:true,force:true}));
  const password='Test-only:/@?&$!password-2026';
  prepareCredentials(base,'fixture',[],password);
  assert.equal(readCredential(base,'owner-password'),password);
  const runtime=readCredential(base,'runtime-password');assert.match(runtime,/^[a-f0-9]{64}$/);
  for(const name of ['owner-password','runtime-password'])assert.equal(fs.statSync(path.join(base,'secrets',name)).mode&0o777,0o600);
  prepareCredentials(base,'fixture',['fixture_database'],password);prepareCredentials(base,'fixture',['fixture_database']);
  assert.equal(readCredential(base,'runtime-password'),runtime);
  assert.throws(()=>prepareCredentials(base,'fixture',[],'another-valid-password'),/preserved/);
  assert.equal(readCredential(base,'owner-password'),password);
});
test('never regenerates missing, partial, unsafe or symlink secrets',t=>{
  const base=fs.mkdtempSync(path.join(os.tmpdir(),'wr-credentials-'));t.after(()=>fs.rmSync(base,{recursive:true,force:true}));
  assert.throws(()=>prepareCredentials(base,'fixture',['fixture_database']),/missing secrets/);
  prepareCredentials(base,'fixture',[]);
  const owner=path.join(base,'secrets','owner-password');fs.chmodSync(owner,0o644);
  assert.throws(()=>readCredential(base,'owner-password'),/private credential/);fs.chmodSync(owner,0o600);
  fs.unlinkSync(owner);assert.throws(()=>prepareCredentials(base,'fixture',[]),/Partial/);
  fs.symlinkSync(path.join(base,'secrets','runtime-password'),owner);assert.throws(()=>prepareCredentials(base,'fixture',[]),/private credential/);
});
test('PG password input is lossless in Docker password files',()=>{
  for(const value of ['short','a'.repeat(129),' '.repeat(16),'a'.repeat(16)+'\n','한글비밀번호입니다123456',null])assert.equal(validOwnerPassword(value),false);
  for(const value of ['a'.repeat(16),'a'.repeat(128),'Special:/@?&$![]{}password'])assert.equal(validOwnerPassword(value),true);
});
