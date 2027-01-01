'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),Golf=require('./metrics.js');
const src=fs.readFileSync(__dirname+'/api.js','utf8');
let requests=[],fail=false;
const response=data=>({ok:true,json:async()=>data});
async function fixture(url){
 requests.push(url);
 if(url.includes('/record/'))return response([{distance:230,ground:'페어웨이',ballFlight:'SYNTHETIC_FADE',ballData:{launchAngle:12.3,sideSpin:240},moviePath:'secret-media-url',userId:'secret-user-value',privateMap:{AlicePrivate:9}},{distance:150,ground:'그린',ballFlight:null,ballData:{launchAngle:16.1}}]);
 if(url.includes('/nasmo/tournament/'))return response([{holeNo:1,nasmoSeq:123,other:'secret-list-value'}]);
 if(url.endsWith('/nasmo/123'))return fail?{ok:false,status:503}:response({holeNo:1,clubType:'DRIVER',carry:240,ballSpeed:65,videoUrl:'secret-video-value'});
 throw Error('unexpected request');
}
const {describeFields,createFieldAudit,courseCandidate,createTeeSource,createMediaSource}=new Function('Golf','fetch',src+';return {describeFields,createFieldAudit,courseCandidate,createTeeSource,createMediaSource}')(Golf,fixture);
(async()=>{
 let n=0;const eq=(a,b)=>{assert.deepEqual(a,b);n++};
 const tee=createTeeSource(new Map([['A',{pg:'101',uid:'private-user',holes:[{no:1}]}]]));
 const media=createMediaSource(new Map([['A',{pg:'101',user:'11'}]]),'1340303');
 eq(requests.length,0);
 const shot=await tee.inspect('A',1),fields=new Map(shot.fields.map(x=>[x.path,x]));
 eq(fields.get('$[].ballFlight').types,['null','string']);
 eq(fields.get('$[].ballFlight').count,2);
 eq(fields.get('$[].ballFlight').candidate,true);
 eq(fields.get('$[].ballData.launchAngle').candidate,true);
 eq(fields.get('$[].ballData.sideSpin').count,1);
 eq(fields.get('$[].moviePath').candidate,false);
 eq(fields.has('$[].privateMap.AlicePrivate'),false);
 const m=await media.inspect('A',1);eq(requests.length,3);
 eq(m.detailStatus,'선택 홀 첫 영상 1개');
 eq(m.detail.fields.find(x=>x.path==='$.ballSpeed').candidate,true);
 const all=JSON.stringify({shot,m});
 for(const value of ['SYNTHETIC_FADE','secret-media-url','secret-user-value','secret-video-value','secret-list-value','private-user','AlicePrivate'])eq(all.includes(value),false);
 const missing=await media.inspect('A',2);eq(missing.detail,null);eq(missing.detailStatus,'선택 홀 영상 없음');
 fail=true;const partial=await media.inspect('A',1);eq(partial.detail,null);eq(partial.detailStatus,'상세 조회 실패 · HTTP 503');eq(!!partial.list,true);
 const limit=describeFields(Array.from({length:80},()=>({ballSpeed:1})));eq(limit.limited,true);
 eq(describeFields({'12345678':1,'a/b':2}).omitted,2);
 await assert.rejects(()=>tee.inspect('unknown',1),/샷 조회 정보 없음/);n++;
 const ctrl=new AbortController();ctrl.abort();await assert.rejects(()=>tee.inspect('A',1,ctrl.signal),/CANCELLED/);n++;
 const a=createFieldAudit();a.record('카드',{scorecardInfo:{ccNo:55,userId:'private-test',avgPutting:null},scorecardHole:[{score:1}]});a.record('카드',{scorecardInfo:{ccNo:55,avgPutting:2}});const ar=a.report().groups[0];eq(ar.responses,2);eq(ar.fields.find(f=>f.path==='$.scorecardInfo.avgPutting').nonNull,1);eq(ar.fields.find(f=>f.path==='$.scorecardInfo.avgPutting').count,2);eq(JSON.stringify(ar).includes('private-test'),false);eq(ar.fields.some(f=>f.path==='$.scorecardHole[].score'),true);
 eq(courseCandidate([{ccNo:55,outCourse:'A',inCourse:'B'},{ccNo:'55',outCourse:'A',inCourse:'B'}]),{courseId:'55',courseOrder:['A','B']});eq(courseCandidate([{ccNo:55,outCourse:'A',inCourse:'B'},{ccNo:56,outCourse:'A',inCourse:'B'}]),null);eq(courseCandidate([{ccNo:55,outCourse:'A',inCourse:'A'}]),null);
 console.log(n+' schema inspection assertions passed');
})().catch(e=>{console.error(e);process.exitCode=1});

