'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),Golf=require('./metrics.js'),X=require('./extras.js');
let calls=[],active=0,peak=0,fail=true;
const response=data=>({ok:true,json:async()=>data});
async function fixture(url){
 calls.push(url);
 if(url.includes('/tournament/'))return response(url.endsWith('/102/12')?[]:Array.from({length:40},(_,i)=>({holeNo:1,nasmoSeq:100+i})));
 const seq=Number(url.split('/').at(-1));
 active++;peak=Math.max(peak,active);await Promise.resolve();active--;
 if(seq===102&&fail)return {ok:false,status:503};
 if(seq===103)return response({holeNo:2,clubType:'DRIVER',carry:300,moviePath:'x.mp4'});
 if(seq===104)return response({holeNo:1,clubType:'IRON',carry:0});
 if(seq===105)return response({holeNo:1,clubType:'UNRECOGNIZED',carry:12});
 return response({holeNo:1,clubType:'DRIVER',carry:seq===100?200:220,ballFlight:seq===100?1:seq===101?2:seq===106?3:0,moviePath:'test/a.mp4'});
}
const source=fs.readFileSync(__dirname+'/api.js','utf8');
const make=new Function('Golf','fetch',source+';return createMediaSource')(Golf,fixture);
(async()=>{
 let n=0;const eq=(a,b)=>{assert.deepEqual(a,b);n++};
 const m=make(new Map([['A',{pg:'101',user:'11'}],['B',{pg:'102',user:'12'}]]),'1340303');
 await m.list('A');await m.clip('A','100');eq(calls.length,2);
 let progress=0;const a=await m.statistics('A',(done,total)=>{progress=done;assert.equal(total,36)});
 eq(a.listed,40);eq(a.requested,36);eq(a.rows.length,36);eq(progress,36);eq(calls.length,37);eq(peak<=3,true);
 eq(a.rows.filter(x=>x.status==='error').length,2);
 eq(a.rows.every(x=>Object.keys(x).sort().join(',')==='carry,club,flight,no,status'),true);
 const c=X.clubSampleSummary(a);eq(c.received,34);eq(c.failed,2);eq(c.known,33);eq(c.carryN,33);eq(c.groups.find(x=>x.club==='IRON').mean,null);eq(c.groups.find(x=>x.club===null).mean,12);
 const f=c.flight.groups.find(x=>x.club==='DRIVER');eq(f.known,3);eq(f.categories.map(x=>x.count),[1,1,1]);eq(f.unknown,f.total-3);eq(c.flight.failed,2);
 const z=X.flightSampleSummary({listed:7,requested:7,rows:[{status:'ok',club:'DRIVER',flight:1},{status:'ok',club:'DRIVER',flight:2},{status:'ok',club:'DRIVER',flight:null},{status:'ok',club:'IRON',flight:3},{status:'ok',club:'PUTTER',flight:1},{status:'ok',club:null,flight:1},{status:'error'}]});eq(z.groups.find(g=>g.club==='DRIVER').categories.map(c=>c.rate),[50,50,0]);eq(z.groups.find(g=>g.club==='ALL').known,3);eq(z.groups.find(g=>g.club==='ALL').unknown,1);eq(z.unknownClub,1);eq(z.putters,1);eq(z.groups.find(g=>g.club==='WOOD').categories[0].rate,null);
 fail=false;await m.statistics('A');eq(calls.length,41);eq((await m.statistics('B')).listed,0);
 const ctrl=new AbortController();ctrl.abort();await assert.rejects(()=>m.statistics('A',()=>{},ctrl.signal),/CANCELLED/);n++;
 const q=X.clubSampleSummary({listed:4,requested:4,rows:[{status:'ok',club:'IRON',carry:100},{status:'ok',club:'IRON',carry:140},{status:'ok',club:'IRON',carry:0},{status:'error'}]});
 eq(q.groups.find(x=>x.club==='IRON').n,2);eq(q.groups.find(x=>x.club==='IRON').mean,120);eq(q.groups.find(x=>x.club==='IRON').min,100);eq(q.groups.find(x=>x.club==='IRON').max,140);eq(q.groups.find(x=>x.club==='IRON').sd,Math.sqrt(800));eq(X.clubSampleSummary({listed:0,requested:0,rows:[]}).groups[0].mean,null);
 const l=X.landingSummary({expected:3,rows:[{status:'ok',shots:[{ground:'페어웨이'},{ground:'그린'},{ground:'컨시드'}]},{status:'ok',shots:[{ground:'OB'},{ground:'드랍존'},{ground:'홀인'},{ground:'더블파'}]},{status:'error',shots:[]}]});
 eq(l.received,2);eq(l.groups.map(g=>[g.phase,g.total,g.n]),[['all',7,4],['first',2,2],['later',5,2]]);
 eq(l.groups[0].categories.find(x=>x.key==='green').rate,50);eq(l.groups[1].categories.find(x=>x.key==='ob').rate,50);eq(l.groups[0].categories.find(x=>x.key==='unknown').count,2);eq(l.groups[0].categories.find(x=>x.key==='drop').rate,null);
 eq(X.landingSummary({expected:0,rows:[]}).groups[0].categories[0].rate,null);
 console.log(n+' club and landing sample assertions passed');
})().catch(e=>{console.error(e);process.exitCode=1});

