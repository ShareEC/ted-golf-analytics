'use strict';
const a=require('node:assert/strict'),fs=require('node:fs'),Golf=require('./metrics.js');
let calls=[];
const all=[{userNo:1},{userNo:2},{userNo:3}],names=['A','B','C'];
const row=(userNo,rank,distance)=>({userNo,rank,distance,userId:'private-id'});
const long={courseName:'LAKE',holeNo:6,ranks:[row(2,2,250),row(1,1,304)]};
const near={courseName:'PINE',holeNo:7,ranks:[row(3,1,.93),row(2,2,2.8)]};
const fetch=async url=>{calls.push(url);return {ok:true,json:async()=>({data:url.includes('/1?')?long:near})};};
const {normalizeDistanceRank:norm,loadDistanceRanks:load}=new Function('Golf','fetch',fs.readFileSync(__dirname+'/api.js','utf8')+';return {normalizeDistanceRank,loadDistanceRanks}')(Golf,fetch);
(async()=>{
 let n=0;const eq=(x,y)=>{a.deepEqual(x,y);n++};
 const l=norm(long,1,all,names),p=norm(near,2,all,names);
 eq(l.overall,15);eq(p.overall,7);eq(l.rows.map(r=>r.name),['A','B']);eq(p.rows.map(r=>r.rank),[1,2]);eq(p.rows[0].distance,.93);
 eq(Object.keys(l.rows[0]).sort(),['distance','name','rank']);eq(JSON.stringify(l).includes('private-id'),false);
 eq(norm({...near,ranks:[]},2,all,names).rows,[]);
 eq(norm({...near,ranks:[row(1,1,0)]},2,all,names).rows[0].distance,0);
 eq(norm({...long,ranks:[row(1,1,250),row(2,1,250)]},1,all,names).rows.map(r=>r.rank),[1,1]);
 for(const bad of [{...long,holeNo:15},{...long,courseName:'UNKNOWN'},{...long,ranks:[row(9,1,300)]},{...long,ranks:[row(1,1,300),row(1,2,250)]},{...long,ranks:[row(1,1,null)]},{...long,ranks:[row(1,0,300)]},{...long,ranks:[row(1,1,250),row(2,2,300)]}]){
  a.throws(()=>norm(bad,1,all,names));n++;
 }
 const d=await load('123',all,names);eq(d.map(x=>x.status),['ok','ok']);eq(calls.length,2);eq(calls.every(u=>u.includes('rank/distance/123/')),true);
 console.log(n+' official distance rank assertions passed');
})().catch(e=>{console.error(e);process.exitCode=1});
