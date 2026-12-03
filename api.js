'use strict';
// Independent adapter, based on observed public source paths. No credentials or guessed routes.
const Fairway='https://fairway.golfzon.com/v1/tournament/';
async function request(path){
 const ctrl=new AbortController(),t=setTimeout(()=>ctrl.abort(),12000);
 try{
  let r;try{r=await fetch(Fairway+path,{signal:ctrl.signal,credentials:'omit',cache:'no-store'});}catch(e){throw Error(ctrl.signal.aborted?'TIMEOUT (12초)':'NETWORK/CORS');}
  if(!r.ok)throw Error('HTTP '+r.status);
  try{return await r.json()}catch(e){throw Error(ctrl.signal.aborted?'TIMEOUT (12초)':'JSON 응답 오류');}
 }finally{clearTimeout(t);}
}

const ShotEndpoint='https://lobby.golfzon.com/v1/dotcom/scorecard/score/target/';
async function requestShot(ref,no,signal){
 const ctrl=new AbortController(),abort=()=>ctrl.abort();
 if(signal?.aborted)throw Error('CANCELLED');
 signal?.addEventListener('abort',abort,{once:true});
 const timer=setTimeout(abort,12000);
 try{
  let response;try{response=await fetch(ShotEndpoint+encodeURIComponent(ref.pg)+'/course/'+encodeURIComponent(ref.uid)+'/record/'+no+'/list',{signal:ctrl.signal,credentials:'omit',cache:'no-store'});}catch(e){throw Error(signal?.aborted?'CANCELLED':ctrl.signal.aborted?'TIMEOUT':'NETWORK/CORS');}
  if(!response.ok)throw Error('HTTP '+response.status);
  let data;try{data=await response.json()}catch(e){throw Error('JSON 오류')}
  if(!Array.isArray(data)||data.length>64||data.some(x=>!x||typeof x!=='object'||Array.isArray(x)))throw Error('샷 응답 형식 미확인');
  return data.map(x=>{const d=Golf.num(x.distance);return {distance:d!==null&&d>=0?d:null,ground:typeof x.ground==='string'?x.ground.slice(0,100):''};});
 }finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
}
function createTeeSource(refs){
 // Per-hole normalized ordered shot lists shared by all selected-player analysis modes.
 // Identifiers remain only in this closure, and are not persisted.
 const cache=new Map();
 async function loadHoles(name,mode,progress=()=>{},signal){
  const ref=refs.get(name);if(!ref?.uid)throw Error('샷 조회 정보 없음');
  if(signal?.aborted)throw Error('CANCELLED');
  const holes=ref.holes.filter(h=>h.no!==7&&h.no!==15&&(mode!=='tee'||h.par>=4));
  let cursor=0,done=0;const rows=[];
  async function worker(){
   while(cursor<holes.length&&!signal?.aborted){
    const h=holes[cursor++],key=JSON.stringify([name,h.no]);let shots=[],status='empty',reason='';
    try{
     shots=cache.get(key)||await requestShot(ref,h.no,signal);
     if(signal?.aborted)return;
     if(shots.length){status='ok';if(shots.every(x=>x.distance!==null&&x.ground))cache.set(key,shots);}
    }catch(e){if(signal?.aborted)return;status='error';reason=e.message;}
    rows.push({no:h.no,par:h.par,score:h.score,putts:h.putts,status,reason,shots});
    progress(++done,holes.length);
   }
  }
  await Promise.all(Array.from({length:3},worker));if(signal?.aborted)throw Error('CANCELLED');
  rows.sort((a,b)=>a.no-b.no);return {rows,expected:holes.length};
 }
 return {
  available:name=>!!refs.get(name)?.uid,
  maxDistance:name=>refs.get(name)?.maxDistance??null,
  async load(name,progress,signal){
   const data=await loadHoles(name,'tee',progress,signal);
   return {...data,rows:data.rows.map(({shots,...r})=>({...r,distance:shots[0]?.distance??null,ground:shots[0]?.ground??''}))};
  },
  loadApproach:(name,progress,signal)=>loadHoles(name,'all',progress,signal),
  loadPutting:(name,progress,signal)=>loadHoles(name,'all',progress,signal)
 };
}
async function loadBest(wtm,progress=()=>{},showNames=false,onRanking=()=>{}){if(!/^\d+$/.test(wtm))throw Error('대회 번호 오류');const s=(await request('info/'+wtm+'/summary')).data;if(!s||!Array.isArray(s.ccInfo)||!s.ccInfo[0]?.tsCode)throw Error('코스 요약 구조 미확인');const ts=String(s.ccInfo[0].tsCode), all=[], keys=new Set();let exhausted=false;
 for(let page=1;page<=10;page++){const q=new URLSearchParams({page:String(page),rows:'100',orderType:'1',grade:'',gender:'',tsCode:ts});const data=(await request('rank/stroke/course/'+encodeURIComponent(ts)+'?'+q)).data;if(!Array.isArray(data))throw Error('순위 응답 형식 변경');for(const p of data){if(p.userNo==null||p.pgCode==null)throw Error('라운드 키 없음');const k=String(p.userNo);if(keys.has(k))throw Error('페이지 중복 또는 베스트 순위 구조 불일치');keys.add(k);all.push(p)}if(data.length<100){exhausted=true;break}}
 if(!exhausted)throw Error('페이지 제한 도달: 전체 조회 불확실');if(!all.length)throw Error('조회 가능한 참가자 없음');if(all.length>100)throw Error('MVP 호출량 상한 100명 초과');
 const base=all.map((p,i)=>showNames&&typeof p.userNickname==='string'&&p.userNickname.trim()?p.userNickname.trim().slice(0,75):'참가자 '+String(i+1).padStart(2,'0'));
 const reserved=new Set(base),used=new Set();
 const names=base.map((name,i)=>{let candidate=name;if(base.filter(x=>x===name).length>1||used.has(name)){let j=1;do{candidate=name+' (#'+(i+1)+(j===1?'':'-'+j)+')';j++;}while(reserved.has(candidate)||used.has(candidate));}used.add(candidate);return candidate;});
 const integer=(x,min=-Infinity)=>{const v=Golf.num(x);return Number.isInteger(v)&&v>=min?v:null;};
 const ranking=all.map((p,i)=>({name:names[i],rank:integer(p.rank,1),score:integer(p.score)}));onRanking(ranking,{eventName:String(s.wtmName||'TED Championships 2026'),joinCount:s.joinCount,roundCount:s.roundCount});
 // No raw identifiers leave this transient scope; aliases not stable across requests.
 let next=0,failed=0;const rounds=[],teeRefs=new Map(),failures=new Map();async function worker(){while(next<all.length){const i=next++,p=all[i];try{const data=(await request('scorecard/'+encodeURIComponent(p.pgCode)+'/'+encodeURIComponent(p.userNo))).data,si=data.scorecardInfo;const r=Golf.validate({player:names[i],roundKey:'best-'+(i+1),date:typeof si.gameDate==='string'?si.gameDate:'',officialRank:ranking[i].rank,avgDistance:si.avgDistance,fir:si.onFairway,gir:si.onGreen,holes:data.scorecardHole.map(h=>({no:h.holeNo,par:h.basicPar,score:h.score,putts:h.puttingCount}))});const rankScore=ranking[i].score;if(rankScore===null||Golf.metric(r).total!==rankScore)throw Error('순위/스코어 합계 불일치');rounds.push(r);if((typeof si.userId==='string'&&si.userId.trim()&&si.userId.length<=256)||Number.isFinite(si.userId)){const max=Golf.num(si.maxDistance);teeRefs.set(r.player,{pg:String(p.pgCode),uid:String(si.userId),holes:r.holes,maxDistance:max!==null&&max>0?max:null})}else{const max=Golf.num(si.maxDistance);if(max!==null&&max>0)teeRefs.set(r.player,{pg:null,uid:null,holes:r.holes,maxDistance:max})}}catch(e){failed++;const reason=/^HTTP \d{3}$|^TIMEOUT \(12초\)$|^NETWORK\/CORS$|^JSON 응답 오류$|^순위\/스코어 합계 불일치$/.test(e.message)?e.message:'스코어카드 구조·유효성 오류';failures.set(reason,(failures.get(reason)||0)+1);}progress(rounds.length+failed,all.length)}}
 await Promise.all(Array.from({length:3},worker));const failureText=[...failures.entries()].sort((a,b)=>a[0].localeCompare(b[0])).map(([k,n])=>k+' '+n+'명').join(', ');if(!rounds.length)throw Error('유효한 스코어카드 없음'+(failureText?' ('+failureText+')':''));if(new Set(rounds.map(r=>r.holes.map(h=>h.par).join(','))).size!==1)throw Error('코스 Par 배열 불일치: 상세 비교 보류');rounds.sort((a,b)=>(a.officialRank??Infinity)-(b.officialRank??Infinity)||Number(a.roundKey.slice(5))-Number(b.roundKey.slice(5)));const snapshotEligible=showNames===true&&ranking.every(r=>r.rank!==null&&r.score!==null)&&failed===0&&rounds.length===all.length&&all.every(p=>typeof p.userNickname==='string'&&p.userNickname.trim().length>0&&p.userNickname.trim().length<=75)&&new Set(all.map(p=>p.userNickname.trim())).size===all.length;return {teeSource:createTeeSource(teeRefs),snapshotEligible,ranking,dataset:Golf.dataset({schemaVersion:1,kind:'best',eventName:String(s.wtmName||'TED Championships 2026'),courseKey:ts,rounds}),message:`유효 ${rounds.length}/${all.length}명 · 실패 ${failed}명${failureText?' ('+failureText+')':''} · 공식 요약 참가 ${s.joinCount??'미확인'}명 / 누적 ${s.roundCount??'미확인'}라운드 · 전체 이력 아님 · 첫 번째 코스 기준 · 별칭/동명 구분 번호는 조회 순서 기준`};}
