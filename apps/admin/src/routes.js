// SPDX-License-Identifier: Apache-2.0
export const roomTabLabels = {
  operations: '입장 운영',
  settings: '대기열 설정',
  schedule: '입장 예약',
  verification: '연결 확인',
};

const consolePageLabels = {
  dashboard: '대시보드',
  login: '대시보드',
  setup: '대시보드',
  session: '대시보드',
  rooms: '대기열 관리',
  new: '새 대기열 만들기',
  runtime: '서비스에 적용',
  admissions: '입장 운영',
  security: '사용자 · 보안 설정',
  'traffic-lab': '트래픽 테스트',
  'not-found': '화면을 찾을 수 없습니다',
};

export function consolePageLabel(route) {
  return route.page === 'room' ? roomTabLabels[route.tab] : consolePageLabels[route.page];
}

export function parseRoute(path) {
  const fixed={'/':{page:'dashboard'},'/rooms':{page:'rooms'},'/rooms/new':{page:'new'},'/dashboard/runtime':{page:'runtime'},'/dashboard/admissions':{page:'admissions'},'/settings':{page:'security'},'/traffic-lab':{page:'traffic-lab'},'/auth/session':{page:'session'},'/auth/login':{page:'login'},'/setup':{page:'setup'}};
  if(Object.hasOwn(fixed,path))return fixed[path];
  const match=/^\/rooms\/([a-z][a-z0-9_-]{0,63})(?:\/(operations|settings|schedule|verification))?$/.exec(path);
  return match?{page:'room',roomId:match[1],tab:match[2]??'operations'}:{page:'not-found'};
}
export function navigate(path,{saved=false,replace=false}={}) {
  if(parseRoute(path).page==='not-found')throw new Error('Unknown console route');
  if(location.pathname!==path){history[replace?'replaceState':'pushState'](saved?{wrNotice:'draft-saved'}:null,'',path);dispatchEvent(new PopStateEvent('popstate'));}
}
export function subscribeRoute(listener){addEventListener('popstate',listener);return()=>removeEventListener('popstate',listener);}
export function routeSnapshot(){return location.pathname;}
