// SPDX-License-Identifier: Apache-2.0
export const WAITING_TEMPLATES=Object.freeze([
  {id:'calm',name:'Calm',label:'기본형',description:'여백과 차분한 상태 안내'},
  {id:'ticket',name:'Ticket',label:'티켓형',description:'내 대기 순번을 크게 강조'},
  {id:'card',name:'Card',label:'카드형',description:'브랜드 영역과 대기 정보를 분리'},
]);
export const waitingTemplate=id=>WAITING_TEMPLATES.find(item=>item.id===id)??WAITING_TEMPLATES[0];
