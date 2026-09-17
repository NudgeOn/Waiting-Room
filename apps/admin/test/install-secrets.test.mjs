// SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFragmentSecret,clearFragmentSecret,generateDatabasePassword} from '../src/install-secrets.js';
test('fragment reads stay pure across suspended or repeated React renders',t=>{
  const token='a'.repeat(43),calls=[];
  const oldLocation=globalThis.location,oldHistory=globalThis.history;
  globalThis.location={hash:'#installToken='+token,pathname:'/setup'};
  globalThis.history={replaceState:(...args)=>{calls.push(args);globalThis.location.hash='';}};
  t.after(()=>{if(oldLocation===undefined)delete globalThis.location;else globalThis.location=oldLocation;if(oldHistory===undefined)delete globalThis.history;else globalThis.history=oldHistory;});
  assert.equal(readFragmentSecret('installToken'),token);assert.equal(readFragmentSecret('installToken'),token);assert.equal(calls.length,0);
  clearFragmentSecret();assert.deepEqual(calls,[[null,'','/setup']]);assert.equal(readFragmentSecret('installToken'),'');
  globalThis.location.hash='#installToken=invalid';assert.equal(readFragmentSecret('installToken'),'');clearFragmentSecret();assert.equal(globalThis.location.hash,'');
});
test('generated PG credentials are independent 256-bit values',()=>{
  const first=generateDatabasePassword(),second=generateDatabasePassword();assert.match(first,/^[a-f0-9]{64}$/);assert.match(second,/^[a-f0-9]{64}$/);assert.notEqual(first,second);
});
