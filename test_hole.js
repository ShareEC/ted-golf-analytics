'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),Golf=require('./metrics.js');
const src=fs.readFileSync(__dirname+'/api.js','utf8');let requests=[],fail=true;
async function fetchFixture(url){
 requests.push(url);const no=Number(url.match(/record\/(\d+)/)[1]);
 if(no===2&&fail)return {ok:false,status:503};
 return {ok:true,json:async()=>no===3?[]:[{distance:220,ground:'페어웨이',ballFlight:'FADE',userId:'private'},{distance:'120',ground:'그린'},{distance:2,ground:'홀인'}]};
}
const create=new Function('Golf','fetch',src+';return createTeeSource')(Golf,fetchFixture);
(async()=>{
 let count=0;const eq=(a,b)=>{assert.deepEqual(a,b);count++};
 const holes=Array.from({length:18},(_,i)=>({no:i+1,par:4,score:0,putts:2}));
 const s=create(new Map([['A',{pg:'1',uid:'a',holes}],['B',{pg:'2',uid:'b',holes}]]));
 eq(requests.length,0);const first=await s.loadHole('A',1);eq(first.status,'ok');eq(first.shots.length,3);eq(first.shots[1].distance,120);eq(first.score,0);eq(first.putts,2);eq(Object.keys(first.shots[0]).sort(),['distance','ground']);eq(requests.length,1);
 await s.loadHole('A',1);eq(requests.length,1);
 eq((await s.loadHole('A',2)).reason,'HTTP 503');eq((await s.loadHole('A',3)).status,'empty');
 fail=false;eq((await s.loadHole('A',2)).status,'ok');eq(requests.length,4);
 await s.loadApproach('A');eq(requests.length,18); // 14 remaining holes, including empty hole retry
 await s.loadHole('A',1);eq(requests.length,18);
 await s.loadHole('B',1);eq(requests.length,19);
 eq(requests.at(-1).includes('/2/course/b/record/1/list'),true);
 for(const no of [0,7,15,19,1.5]){await assert.rejects(()=>s.loadHole('A',no),/조회 가능한 홀 없음/);count++;}
 eq(requests.length,19);
 const ctrl=new AbortController();ctrl.abort();await assert.rejects(()=>s.loadHole('A',1,ctrl.signal),/CANCELLED/);count++;
 console.log(count+' single-hole shot assertions passed');
})().catch(e=>{console.error(e);process.exitCode=1});
