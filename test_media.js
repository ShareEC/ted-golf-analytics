'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),Golf=require('./metrics.js');
let count=0,requests=[],badPath=false,badPar=false,labels=false;
const eq=(a,b)=>{assert.deepEqual(a,b);count++};
const response=data=>({ok:true,json:async()=>data});
async function fetchFixture(url){
 requests.push(url);
 if(url.includes('/details/hole-info'))return response({holeInfoList:Array.from({length:2},(_,g)=>Array.from({length:9},(_,i)=>({...(labels?{courseName:g===0?'B':'A'}:{}),basicPar:badPar&&g===0&&i===0?3:4,backTee:400+g*10+i,...(g===0?{whiteTee:350+i}:{}),ladyTee:g===1&&i===8?null:320+i})))});
 if(url.endsWith('/nasmo/tournament/101/11'))return response([{holeNo:2,nasmoSeq:123,tournamentNasmoSeq:123},{holeNo:1,nasmoSeq:124,tournamentNasmoSeq:125},{holeNo:19,nasmoSeq:126},{holeNo:3,nasmoSeq:'bad/path'}]);
 if(url.endsWith('/nasmo/tournament/102/12'))return response([]);
 if(url.endsWith('/nasmo/124'))return response({holeNo:1,clubType:'DRIVER',carry:220,imagePath:'images/a.jpg',moviePath:badPath?'//evil.example/video.mp4':'clips/a.mp4'});
 if(url.endsWith('/nasmo/125'))return response({holeNo:2,moviePath:'clips/b.mp4'});
 throw Error('unexpected fixture request '+url);
}
const src=fs.readFileSync(__dirname+'/api.js','utf8');
const {createMediaSource,playerAvatar,mediaPath}=new Function('Golf','fetch',src+';return {createMediaSource,playerAvatar,mediaPath}')(Golf,fetchFixture);
(async()=>{
 eq(playerAvatar(12345),'https://i.gzcdn.net/nickimage/45/12345_N.jpg');
 eq(playerAvatar('x/y'),null);
 eq(mediaPath('https://evil.example/x'),null);eq(mediaPath('//evil.example/x'),null);eq(mediaPath('javascript:alert(1)'),null);eq(mediaPath('clips/a.mp4'),'https://nasmothumbnail.golfzon.com/clips/a.mp4');
 const m=createMediaSource(new Map([['A',{avatar:playerAvatar(11),pg:'101',user:'11'}],['B',{avatar:playerAvatar(12),pg:'102',user:'12'}]]),'1340303');
 eq(requests.length,0);eq(m.available('A'),true);eq(m.available('unknown'),false);eq(m.avatar('A'),playerAvatar(11));
 const list=await m.list('A');eq(list.map(x=>[x.no,x.seq]),[[1,'124'],[1,'125'],[2,'123']]);eq(requests.length,1);await m.list('A');eq(requests.length,1);
 badPath=true;await assert.rejects(()=>m.clip('A','124'),/영상 정보 미확인/);count++;
 badPath=false;const clip=await m.clip('A','124');eq(clip.no,1);eq(clip.club,'DRIVER');eq(clip.carry,220);eq(clip.movie,'https://nasmothumbnail.golfzon.com/clips/a.mp4');
 await m.clip('A','124');eq(requests.length,3);
 await assert.rejects(()=>m.clip('A','125'),/홀 불일치/);count++;
 await assert.rejects(()=>m.clip('B','124'),/선택 영상 없음/);count++;
 eq(await m.list('B'),[]);eq(requests.length,5);
 const pars=Array(18).fill(4),course=await m.course(pars);eq(course.length,18);eq(course[0].black,400);eq(course[0].white,350);eq(course[9].white,null);eq(course[9].black,410);eq(course[17].red,null);eq(course.slice(0,9).reduce((s,h)=>s+h.black,0),3636);
 badPar=true;await assert.rejects(()=>m.course(pars),/Par 배열 불일치/);count++;
 badPar=false;const candidate=createMediaSource(new Map(),'1354834',{courseId:'55',courseOrder:['A','B']});eq(candidate.courseAvailable,true);await assert.rejects(()=>candidate.course(pars),/코스명\/순서 검증 불가/);count++;labels=true;const newCourse=await candidate.course(pars);eq(newCourse[0].black,410);eq(newCourse[9].black,400);
 const ctrl=new AbortController();ctrl.abort();await assert.rejects(()=>m.list('A',ctrl.signal),/CANCELLED/);count++;
 console.log(count+' media and course assertions passed');
})().catch(e=>{console.error(e);process.exitCode=1});

