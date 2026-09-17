// SPDX-License-Identifier: Apache-2.0
export function readFragmentSecret(name){
  const value=new URLSearchParams(location.hash.slice(1)).get(name)??'';
  return /^[A-Za-z0-9_-]{43}$/.test(value)?value:'';
}
export function clearFragmentSecret(){
  if(location.hash)history.replaceState(null,'',location.pathname);
}
export function generateDatabasePassword(){
  return [...crypto.getRandomValues(new Uint8Array(32))].map(n=>n.toString(16).padStart(2,'0')).join('');
}
export function downloadSecret(filename,text){
  const url=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));
  const anchor=document.createElement('a');anchor.href=url;anchor.download=filename;document.body.append(anchor);anchor.click();anchor.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export function downloadDatabasePassword(password){
  downloadSecret('waiting-room-postgresql-password.txt','Waiting Room · PostgreSQL\nUser: wr_owner\nDatabase: waiting_room\nPassword: '+password+'\n\nKeep this file private. This is not your administrator login password.\n');
}
