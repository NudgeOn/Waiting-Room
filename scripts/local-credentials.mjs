// SPDX-License-Identifier: Apache-2.0
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export function validOwnerPassword(value){return typeof value==='string'&&/^[!-~]{16,128}$/.test(value);}
export function privateDirectory(dir){fs.mkdirSync(dir,{recursive:true,mode:0o700});const s=fs.lstatSync(dir);if(!s.isDirectory()||(s.mode&0o077))throw Error('Private non-symlink directory required');}
export function readCredential(base,name){
  for(const dir of [base,path.join(base,'secrets')]){const s=fs.lstatSync(dir);if(!s.isDirectory()||(s.mode&0o077))throw Error('Private secret directory required');}
  const file=path.join(base,'secrets',name),s=fs.lstatSync(file);
  if(!s.isFile()||(s.mode&0o077)||s.size>128)throw Error('Invalid private credential file');
  const value=fs.readFileSync(file,'utf8');
  if(name==='owner-password'?!validOwnerPassword(value):!/^[a-f0-9]{64}$/.test(value))throw Error('Invalid private credential file');
  return value;
}
export function prepareCredentials(base,project,volumes,ownerPassword){
  if(ownerPassword!==undefined&&!validOwnerPassword(ownerPassword))throw Error('PG password must be 16–128 printable ASCII characters without spaces.');
  const dir=path.join(base,'secrets'),names=['owner-password','runtime-password'];
  const present=names.map(name=>fs.existsSync(path.join(dir,name)));
  if(present.some(Boolean)&&!present.every(Boolean))throw Error('Partial secret set; restore matching files. No credentials regenerated.');
  if(present.every(Boolean)){
    const owner=readCredential(base,names[0]);readCredential(base,names[1]);
    if(ownerPassword!==undefined&&ownerPassword!==owner)throw Error('Existing PG password is preserved; this wizard does not rotate credentials.');
    return;
  }
  if(volumes.some(v=>v===project+'_database'||v===project+'_state'))throw Error('Existing install volume with missing secrets; restore matching secret backup.');
  privateDirectory(base);privateDirectory(dir);
  for(const name of names)fs.writeFileSync(path.join(dir,name),name==='owner-password'&&ownerPassword!==undefined?ownerPassword:crypto.randomBytes(32).toString('hex'),{mode:0o600,flag:'wx'});
}
