'use strict';
// Live, read-only probe. No credentials, raw bodies, player identifiers or URLs with IDs in output.
const fs=require('node:fs');
const Fairway='https://fairway.golfzon.com/v1/tournament/';
const Lobby='https://lobby.golfzon.com/v1/dotcom/';
const origin='https://shareec.github.io';
const courseId='100001080',eventId='1354834',rows=[];
const decimal=x=>/^\d{1,20}$/.test(String(x??''))?String(x):null;
const enc=encodeURIComponent;
async function probe(label,url,check,image=false){
 let status='—',ms=Date.now(),cors='—',detail='';
 try {
  const r=await fetch(url,{signal:AbortSignal.timeout(12000),redirect:'error',headers:{Origin:origin,Accept:image?'image/*':'application/json'}});
  status=String(r.status);
  const allow=r.headers.get('access-control-allow-origin');cors=allow==='*'||allow===origin?'허용 표시':allow?'다른 Origin':'헤더 없음';
  if(!r.ok){await r.body?.cancel();detail='HTTP 오류';return null;}
  if(image){const valid=(r.headers.get('content-type')||'').startsWith('image/');await r.body?.cancel();detail=valid?'이미지 Content-Type 확인':'이미지 형식 미확인';return valid;}
  const data=await r.json();detail=check(data);return data;
 }catch(e){detail=e.name==='TimeoutError'||e.name==='AbortError'?'시간 초과':e instanceof SyntaxError?'JSON 오류':'네트워크/응답 실패';return null;}
 finally{rows.push({label,status,ms:Date.now()-ms,cors,detail});}
}
const skipped=(label,detail)=>rows.push({label,status:'—',ms:0,cors:'—',detail});
(async()=>{
 const [summary,course]=await Promise.all([
  probe('대회 요약',Fairway+'info/'+eventId+'/summary',d=>Array.isArray(d?.data?.ccInfo)?'코스 정보 '+d.data.ccInfo.length+'개':'응답 구조 미확인'),
  probe('군산 토너먼트 코스 제원',Lobby+'courses/course/'+courseId+'/details/hole-info',d=>{const g=d?.holeInfoList;return Array.isArray(g)?'그룹 '+g.length+'개 · 홀 '+g.flat().length+'개 · 맵 경로 '+g.flat().filter(x=>typeof x?.mapUrl==='string').length+'개':'코스 구조 미확인';})
 ]);
 const path=Array.isArray(course?.holeInfoList)?course.holeInfoList.flat().find(x=>typeof x?.mapUrl==='string'&&/^\/[A-Za-z0-9_/-]+\.(jpg|jpeg|png|webp)$/i.test(x.mapUrl)&&!x.mapUrl.includes('//'))?.mapUrl:null;
 if(path)await probe('지도 이미지 (1개)', 'https://i.gzcdn.net/images/cc'+path,()=>'',true);else skipped('지도 이미지 (1개)','맵 경로 미확보');
 const ts=decimal(summary?.data?.ccInfo?.[0]?.tsCode);
 if(ts){
  const query=new URLSearchParams({page:'1',rows:'1',orderType:'1',grade:'',gender:'',tsCode:ts});
  const rank=await probe('순위 (1페이지)',Fairway+'rank/stroke/course/'+ts+'?'+query,d=>Array.isArray(d?.data)?'응답 '+d.data.length+'행':'순위 구조 미확인');
  const first=Array.isArray(rank?.data)?rank.data.find(x=>decimal(x.pgCode)&&decimal(x.userNo)):null;
  if(first){
   const card=await probe('스코어카드 (1개)',Fairway+'scorecard/'+decimal(first.pgCode)+'/'+decimal(first.userNo),d=>Array.isArray(d?.data?.scorecardHole)?'홀 '+d.data.scorecardHole.length+'개':'카드 구조 미확인');
   const si=card?.data?.scorecardInfo,uid=si?.userId;
   if((typeof uid==='string'&&uid.trim()&&uid.length<=256)||Number.isFinite(uid)){
    const numeric=x=>x!==null&&x!==undefined&&x!==''&&Number.isFinite(Number(x));
    await probe('1홀 샷 (1개 카드)',Lobby+'scorecard/score/target/'+decimal(first.pgCode)+'/course/'+enc(String(uid))+'/record/1/list',d=>Array.isArray(d)?'샷 '+d.length+'개 · X/Y '+d.filter(x=>numeric(x?.x)&&numeric(x?.y)).length+'개 · 티 '+d.filter(x=>numeric(x?.teeX)&&numeric(x?.teeY)).length+'개':'샷 구조 미확인');
   }else skipped('1홀 샷 (1개 카드)','카드 조회 키 미확보');
  }else{skipped('스코어카드 (1개)','순위 표본 없음');skipped('1홀 샷 (1개 카드)','카드 표본 없음');}
 }else{for(const label of ['순위 (1페이지)','스코어카드 (1개)','1홀 샷 (1개 카드)'])skipped(label,'대회 요약 미확보');}
 const out=['## 골프존 실연결 진단','대회 1354834 · 코스 100001080 · GitHub runner · '+new Date().toISOString(),'| API | HTTP | 응답시간(ms) | CORS 헤더 | 확인 내용 |','|---|---:|---:|---|---|',...rows.map(r=>'| '+[r.label,r.status,r.ms,r.cors,r.detail].join(' | ')+' |'),'서버 연결 및 응답 구조 표본만 검증. 브라우저 CORS와 실제 지도 좌표 정확도는 별개.'];
 const report=out.join('\n');console.log(report);if(process.env.GITHUB_STEP_SUMMARY)fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,report+'\n');
})().catch(()=>{console.log('진단 실행 오류 (원본 응답 미출력)');process.exitCode=1});
