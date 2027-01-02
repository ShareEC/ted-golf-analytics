'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),Golf=require('./metrics.js');
let checks=0;const eq=(a,b)=>{assert.deepEqual(a,b);checks++};
let variant='normal',shotRequests=0,active=0,peak=0,awardRequests=0;let calls=[];
const response=data=>({ok:true,json:async()=>data});
async function fetchFixture(url,{signal}={}){
 calls.push(url);
 if(variant==='network')throw Error('private URL should not leak');
 if(variant==='json')return {ok:true,json:async()=>{throw Error('private payload')}};
 if(url.includes('lobby.golfzon.com')){
  shotRequests++;active++;peak=Math.max(active,peak);await Promise.resolve();active--;
  if(signal?.aborted)throw Error('cancelled');
  return response([{distance:220,ground:'페어웨이',x:1},{distance:100,ground:'그린'},{distance:2,ground:'그린'},{distance:1,ground:'홀인'}]);
 }
 if(url.endsWith('/summary'))return response({data:{ccInfo:variant==='emptyCourse'?[]:[{tsCode:'123',...(variant==='janEmpty'?{ccNo:'100001080',ccName:'군산 CC - 토너먼트',outCourse:'OUT',inCourse:'IN'}:{})}],wtmName:'Fixture',joinCount:variant==='janEmpty'?0:3,roundCount:variant==='janEmpty'?0:6,holeinoneCount:1}});
 if(url.includes('/rank/holeinone/'))return response({data:variant==='officialError'?null:[{userNo:1,holeNo:6,courseName:'PINE',holeinoneDate:'2026-12-01T09:00'}]});
 if(url.includes('/rank/multiple-record/')){awardRequests++;return response({data:[{userNo:1,rank:1,recordCount:4}]});}
 if(url.includes('/rank/stroke/')&&(variant==='janEmpty'||new URL(url).searchParams.get('page')!=='1'))return response({data:[]});
 if(url.includes('/rank/'))return response({data:[1,2,3].map(i=>({userNo:i,pgCode:100+i,rank:variant==='badRank'&&i===2?0:i,score:0,roundCount:variant==='missingCount'&&i===2?null:i,userNickname:variant==='collision'?['A','A','A (#1)'][i-1]:'P'+i}))});
 const i=Number(url.split('/').at(-1));if(variant==='partial'&&i===2)return {ok:false,status:503};
 return response({data:{scorecardInfo:{userId:'test-'+i,avgDistance:220,maxDistance:250,onFairway:60,onGreen:100},scorecardHole:Array.from({length:18},(_,k)=>({holeNo:k+1,basicPar:variant==='mixed'&&i===2&&k===0?3:k===5?3:4,score:variant==='mismatch'&&i===2&&k===0?1:0,puttingCount:2}))}});
}
const {loadBest:load,loadSeasonComparison,withApiSlot,collectStrokeRanks,normalizeDistanceRank,resolveTedEvent,createFieldAudit}=new Function('Golf','fetch',fs.readFileSync(__dirname+'/api.js','utf8')+';return {loadBest,loadSeasonComparison,withApiSlot,collectStrokeRanks,normalizeDistanceRank,resolveTedEvent,createFieldAudit}')(Golf,fetchFixture);
async function reject(expected){await assert.rejects(()=>load('1340303',()=>{},true),expected);checks++;}
(async()=>{
 let r=await load('1340303',()=>{},true);
 eq(r.dataset.rounds.length,3);eq(r.tournamentRecords.holeinone.total,1);eq(r.tournamentRecords.holeinone.complete,true);eq(r.tournamentRecords.holeinone.rows[0].name,'P1');eq(r.tournamentRecords.multiple.length,4);eq(r.tournamentRecords.multiple.every(x=>[1,2].includes(x.type)),true);eq(r.tournamentRecords.multiple[0].rows[0].count,4);eq(r.snapshotEligible,true);eq(r.ranking.map(p=>p.roundCount),[1,2,3]);eq(r.participation.complete,true);eq(awardRequests%4,0);eq(shotRequests,0);eq(r.teeSource.available('P1'),true);eq(JSON.stringify(r.dataset).includes('test-1'),false);
 await r.teeSource.load('P1');eq(shotRequests,15);await r.teeSource.loadApproach('P1');eq(shotRequests,16);await r.teeSource.loadPutting('P1');eq(shotRequests,16);eq(peak<=3,true);
 variant='janEmpty';let jan=await load('1354834',()=>{},true);eq(jan.empty,true);eq(jan.courseInfo.courseId,'100001080');eq(jan.courseInfo.courseOrder,['OUT','IN']);eq(jan.ranking.length,0);eq(calls.some(u=>u.endsWith('/info/1354834/summary')),true);
 variant='normal';const audit=createFieldAudit();jan=await load('1354834',()=>{},true,()=>{},audit);eq(audit.report().groups.length,10);eq(audit.report().groups.some(g=>g.label==='스코어카드'&&g.fields.some(f=>f.path==='$.scorecardHole[].basicPar')),true);eq(JSON.stringify(audit.report()).includes('test-1'),false);
 eq(jan.mediaSource.courseAvailable,false);eq(jan.teeSource.available('P1'),true);
 const janShots=await jan.teeSource.loadApproach('P1');eq(janShots.expected,18);
 const dr=normalizeDistanceRank({holeNo:3,courseName:'NEW COURSE',ranks:[{userNo:1,rank:1,distance:220}]},1,[{userNo:1}],['A'],null);eq(dr.overall,null);eq(dr.hole,3);eq(dr.course,'NEW COURSE');
 eq(resolveTedEvent('1354834'),'1354834');eq(resolveTedEvent('1355061'),'1354834');eq(resolveTedEvent('1340303'),'1340303');
 variant='missingCount';r=await load('1340303',()=>{},true);eq(r.participation.complete,false);eq(r.ranking.map(p=>p.roundCount),[null,null,null]);eq(awardRequests%4,0);
 variant='collision';r=await load('1340303',()=>{},true);eq(new Set(r.ranking.map(x=>x.name)).size,3);eq(r.dataset.rounds.length,3);eq(r.snapshotEligible,false);
 variant='badRank';r=await load('1340303',()=>{},true);eq(r.ranking[1].rank,null);eq(r.snapshotEligible,false);
 variant='partial';r=await load('1340303',()=>{},true);eq(r.ranking.length,3);eq(r.dataset.rounds.length,2);eq(r.message.includes('HTTP 503 1명'),true);eq(r.snapshotEligible,false);
 variant='mismatch';r=await load('1340303',()=>{},true);eq(r.dataset.rounds.length,2);eq(r.message.includes('순위/스코어 합계 불일치'),true);
 variant='mixed';let observed=0;await assert.rejects(()=>load('1340303',()=>{},true,rows=>observed=rows.length),/코스 Par 배열 불일치/);checks++;eq(observed,3);
 variant='emptyCourse';await reject(/코스 요약 구조 미확인/);
 variant='network';await reject(/^Error: NETWORK\/CORS$/);
 variant='json';await reject(/^Error: JSON 응답 오류$/);
 // Pagination regression: short pages, exact boundaries, and incomplete/duplicate responses.
 for(const n of [1,49,50,51,99,100,101,200,500]){
  for(const size of [25,50]){
   let calls=0;
   const rows=Array.from({length:n},(_,i)=>({userNo:i+1,pgCode:i+100}));
   const fetchPage=async path=>{calls++;const p=Number(new URLSearchParams(path.split('?')[1]).get('page'));return {data:rows.slice((p-1)*size,p*size)};};
   const result=await collectStrokeRanks('123',{ccInfo:[{}],joinCount:n},fetchPage);
   eq(result.rows.length,n);eq(result.complete,true);eq(result.termination,'empty');
   eq(calls,Math.ceil(n/size)+1);
  }
 }
 const one={userNo:1,pgCode:1};
 await assert.rejects(()=>collectStrokeRanks('123',{ccInfo:[{}],joinCount:501},async()=>{throw Error('unexpected request')}),/상한 500명/);checks++;
 await assert.rejects(()=>collectStrokeRanks('123',{ccInfo:[{}],joinCount:2},async()=>({data:[one]})),/페이지 중복/);checks++;
 let pageCalls=0;
 await assert.rejects(()=>collectStrokeRanks('123',{ccInfo:[{}],joinCount:2},async()=>({data:pageCalls++===0?[one]:[]})),/인원 불일치/);checks++;
 pageCalls=0;
 eq((await collectStrokeRanks('123',{},async()=>({data:pageCalls++===0?[one]:[]}))).rows.length,1);
 const extraRows=Array.from({length:51},(_,i)=>({userNo:i+1,pgCode:i+100}));
 const under=await collectStrokeRanks('123',{ccInfo:[{}],joinCount:50},async path=>{const p=Number(new URLSearchParams(path.split('?')[1]).get('page'));return {data:extraRows.slice((p-1)*50,p*50)};});
 eq(under.rows.length,51);eq(under.pages,3);eq(under.complete,true);eq(under.expected,50);
 const repeat=await collectStrokeRanks('123',{ccInfo:[{}],joinCount:1},async()=>({data:[one]}));
 eq(repeat.rows.length,1);eq(repeat.complete,false);eq(repeat.termination,'repeat');
 let probeCalls=0;const probe=await collectStrokeRanks('123',{ccInfo:[{}],joinCount:1},async()=>{if(probeCalls++)throw Error('HTTP 404');return {data:[one]};});
 eq(probe.rows.length,1);eq(probe.complete,false);eq(probe.termination,'probe-error');
 // Cross-feature shared queue: occupied slots, queued cancellation, failure recovery.
 let started=0,release=[];
 const block=()=>{started++;return new Promise(resolve=>release.push(resolve))};
 const a=[withApiSlot(block),withApiSlot(block),withApiSlot(block)];
 const ctrl=new AbortController();
 let cancelledStarted=false;
 const cancelled=withApiSlot(()=>{cancelledStarted=true},ctrl.signal);
 const cancellation=assert.rejects(cancelled,/CANCELLED/);
 const queued=withApiSlot(()=>{started++;return 'queued'});
 await Promise.resolve();
 eq(started,3);ctrl.abort();await cancellation;checks++;
 eq(cancelledStarted,false);
 release[0]('done');eq(await queued,'queued');eq(started,4);
 release[1]('done');release[2]('done');await Promise.all(a);
 await assert.rejects(()=>withApiSlot(()=>{throw Error('fixture failure')}),/fixture failure/);checks++;
 eq(await withApiSlot(()=>42),42);
 // Season: rank-only monthly overview, selected cards, no raw IDs, no cross-month fabrication.
 variant='normal';const before=calls.length;const season=await loadSeasonComparison();
 eq(season.months.map(m=>m.id),['1340303','1354834']);eq(season.months.map(m=>m.observed),[3,3]);eq(season.options.length,3);eq(season.options[0].count,2);
 eq(calls.slice(before).filter(u=>u.includes('/scorecard/')).length,0);
 const person=await season.player(0);eq(person.map(r=>r.status),['card','card']);eq(person.map(r=>r.putts),[36,36]);eq(person.map(r=>r.score),[0,0]);eq(Object.hasOwn(person[0],'key'),false);eq(JSON.stringify(season.options).includes('userNo'),false);
 variant='collision';const collisions=await loadSeasonComparison();eq(collisions.options.length,3);eq(collisions.options.filter(o=>o.name==='A').length,2);eq(new Set(collisions.options.map(o=>o.label)).size,3);
 variant='janEmpty';const empties=await loadSeasonComparison();eq(empties.months.every(m=>m.observed===0&&m.average===null),true);eq(empties.options.length,0);
 variant='network';const errors=await loadSeasonComparison();eq(errors.months.every(m=>m.error),true);
 variant='normal';const onlyOne=await loadSeasonComparison(async path=>{
  if(path==='info/1354834/summary')throw Error('blocked');
  return (await fetchFixture('https://fairway.golfzon.com/v1/tournament/'+path)).json();
 });eq(onlyOne.months[1].error,true);eq((await onlyOne.player(0)).map(r=>r.status),['card','error']);
 variant='mismatch';const mismatch=await loadSeasonComparison();eq((await mismatch.player(1)).map(r=>r.status),['rank','rank']);
 console.log(checks+' API regression assertions passed');
})().catch(e=>{console.error(e);process.exitCode=1});


