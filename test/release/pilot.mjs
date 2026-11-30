// SPDX-License-Identifier: Apache-2.0
// Fixed loopback fixture. The smoke test has installed its own six-service project.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import https from 'node:https';
import os from 'node:os';
import {setTimeout as delay} from 'node:timers/promises';

function visitor(method,path,body,headers={}) {
  const data=body && JSON.stringify(body);
  return new Promise((resolve,reject)=>{
    const req=https.request({hostname:'127.0.0.1',port:20443,path,method,agent:false,
      rejectUnauthorized:false,signal:AbortSignal.timeout(15000),
      headers:{...headers,...(data?{'Content-Type':'application/json','Content-Length':Buffer.byteLength(data)}:{})}},
    res=>{
      let raw='';
      res.on('data',chunk=>{raw+=chunk;});
      res.on('error',reject);
      res.on('end',()=>{
        try{resolve({status:res.statusCode,json:JSON.parse(raw)});}
        catch{reject(Error('Gateway did not return JSON'));}
      });
    });
    req.on('error',reject);req.end(data);
  });
}

async function measure(label,count,concurrency,operation,perSecond=0) {
  let next=0;
  const elapsed=[],codes={};
  const begin=performance.now();
  async function worker(){
    while(next<count){
      const i=next++;
      if(perSecond)await delay(Math.max(0,begin+i*1000/perSecond-performance.now()));
      const start=performance.now();
      let status;
      try{status=await operation(i);}catch{status='error';}
      elapsed.push(performance.now()-start);
      codes[status]=(codes[status]??0)+1;
    }
  }
  await Promise.all(Array.from({length:concurrency},worker));
  elapsed.sort((a,b)=>a-b);
  const percentile=p=>Math.round(elapsed[Math.ceil(p*elapsed.length)-1]*10)/10;
  const summary={label,count,concurrency,seconds:+((performance.now()-begin)/1000).toFixed(2),
    p50Ms:percentile(.5),p95Ms:percentile(.95),p99Ms:percentile(.99),maxMs:percentile(1),codes};
  console.log('PILOT '+JSON.stringify(summary));
  return summary;
}

export async function pilot(request,csrf,etag,room) {
  const commandHeaders={'X-CSRF-Token':csrf,'If-Match':etag,'Idempotency-Key':crypto.randomUUID()};
  const published=await request(19443,'/api/admin/v1/config/publish','POST',{},commandHeaders);
  assert.equal(published.status,202);
  for(let attempt=0;;attempt++){
    const out=await request(19443,'/api/admin/v1/config/delivery');
    if(out.status===200 && out.json.state==='applied' && out.json.nodes.length===2 &&
      out.json.nodes.every(n=>n.fresh && n.generation===out.json.generation) &&
      out.json.runtimes.some(r=>r.roomId===room.id && r.runtime.mode==='HOLD'))break;
    assert.ok(attempt<60,'both nodes acknowledge the HOLD room');await delay(1000);
  }
  console.log('PILOT host '+JSON.stringify({cpus:os.availableParallelism(),load:os.loadavg(),ramGiB:+(os.totalmem()/2**30).toFixed(1)}));
  const admin=()=>request(19443,'/api/admin/v1/config/draft').then(r=>r.status);
  const samples=[];
  let activeVisitors;
  async function status(ticket){
    assert.ok(ticket,'ticket was issued');
    const out=await visitor('GET','/_wr/v1/rooms/'+room.publicId+'/status',undefined,{Authorization:'Bearer '+ticket});
    if(out.status===202)assert.equal(out.json.state,'queued');
    return out.status;
  }
  samples.push([await measure('idle-admin',30,1,admin),200]);
  for(const [name,count,concurrency] of [['baseline',12,1],['small',96,8],['burst',240,24]]){
    const tickets=new Array(count);
    async function join(i){
      const out=await visitor('POST','/_wr/v1/tickets',{target:'/shop/cart'},{'Idempotency-Key':crypto.randomUUID()});
      if(out.status===202){
        assert.equal(out.json.roomId,room.publicId);assert.ok(out.json.ticketToken);
        tickets[i]=out.json.ticketToken;
      }
      return out.status;
    }
    const [joins,reads]=await Promise.all([measure(name+'-join',count,concurrency,join),
      name==='baseline'?null:measure(name+'-admin',30,1,admin)]);
    samples.push([joins,202]);if(reads)samples.push([reads,200]);
    // The public API publishes polling intervals up to 20 s. Let every issued
    // ticket become eligible before the read phase, without warming the store.
    await delay(21000);
    samples.push([await measure(name+'-status',count,concurrency,i=>status(tickets[i])),202]);
    activeVisitors=tickets;

  }
  await delay(21000);
  const [polls,adminReads]=await Promise.all([
    measure('steady-status',1200,24,i=>status(activeVisitors[i%activeVisitors.length]),10),
    measure('steady-admin',120,1,admin,1),
  ]);
  samples.push([polls,202],[adminReads,200]);
  for(const [sample,expected] of samples){
    assert.equal(sample.codes[expected],sample.count,sample.label+' success count');
    assert.ok(sample.maxMs<10000,sample.label+' reached the reported 10-second stall');
  }
}
