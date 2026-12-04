'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),Golf=require('./metrics.js'),X=require('./extras.js');
let calls=[];
const res=data=>({ok:true,json:async()=>data});
async function fixture(url){
 calls.push(url);
 if(url.includes('/tournament/'))return res([{holeNo:1,nasmoSeq:101,tournamentNasmoSeq:101},{holeNo:1,nasmoSeq:102},{holeNo:2,nasmoSeq:201}]);
 if(url.endsWith('/101'))return res({holeNo:1,clubType:'DRIVER',carry:220,moviePath:'test/a.mp4'});
 if(url.endsWith('/102'))return res({holeNo:1,clubType:'IRON',carry:125,moviePath:'test/b.mp4'});
 if(url.endsWith('/201'))return res({holeNo:2,clubType:'IRON',carry:100,moviePath:'test/c.mp4'});
 throw Error('unexpected request');
}
const make=new Function('Golf','fetch',fs.readFileSync(__dirname+'/api.js','utf8')+';return createMediaSource')(Golf,fixture);
(async()=>{
 let n=0;const eq=(a,b)=>{assert.deepEqual(a,b);n++};
 const src=make(new Map([['A',{pg:'101',user:'11'}],['B',{pg:'102',user:'12'}]]),'1340303');
 const data=await src.holeClips('A',1);
 eq(data.listed,2);eq(data.requested,2);eq(data.rows.map(x=>x.no),[1,1]);eq(data.rows.map(x=>x.playable),[true,true]);eq(calls.length,3);eq(calls.some(x=>x.endsWith('/201')),false);
 const shots=[{distance:230,ground:'페어웨이'},{distance:130,ground:'그린'},{distance:2,ground:'홀인'}];
 eq(X.holeVideoCandidates(shots,data).map(x=>x.candidate),[1,2]);
 eq(X.holeVideoCandidates([...shots,{distance:225,ground:'러프'}],data).map(x=>x.candidate),[null,2]);
 eq(X.holeVideoCandidates(shots,{...data,listed:3}).map(x=>x.candidate),[null,null]);
 eq(X.holeVideoCandidates(shots,{...data,rows:[data.rows[0],{...data.rows[1],status:'error',carry:null}]}).map(x=>x.candidate),[null,null]);
 eq(X.holeVideoCandidates([{distance:230,ground:'OB'},shots[1]],data).map(x=>x.candidate),[null,2]);
 eq(X.holeVideoCandidates(shots,{...data,rows:[data.rows[0],{...data.rows[1],carry:221}]}).map(x=>x.candidate),[null,null]);
 await src.holeClips('A',1);eq(calls.length,3);
 await src.clip('A','101');eq(calls.length,3);
 const empty=await src.holeClips('A',3);eq(empty.listed,0);eq(empty.rows,[]);
 const b=await src.holeClips('B',1);eq(b.rows.length,2);eq(calls.length,6);
 await assert.rejects(()=>src.holeClips('A',19),/홀 번호 오류/);n++;
 const c=new AbortController();c.abort();await assert.rejects(()=>src.holeClips('A',1,c.signal),/CANCELLED/);n++;
 console.log(n+' hole video assertions passed');
})().catch(e=>{console.error(e);process.exitCode=1});
