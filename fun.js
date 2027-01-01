(function(root){'use strict';
function streak(holes,fn){let best=0,cur=0;for(const h of holes){cur=fn(h)?cur+1:0;best=Math.max(best,cur)}return best;}
function extras(r){const h=r.holes, count=fn=>h.filter(fn).length;let chances=0,saves=0;for(let i=1;i<h.length;i++)if(h[i-1].score>0){chances++;if(h[i].score<=0)saves++}return {parStreak:streak(h,x=>x.score<=0),birdStreak:streak(h,x=>x.score<0),recoveryN:chances,recovery:chances?saves/chances*100:null,birdies:count(x=>x.score<0),eagles:count(x=>x.score<=-2),bounce:saves};}
function match(a,b){let w=0,l=0,t=0;const rows=a.holes.map((h,i)=>{const other=b.holes[i].score,v=Math.sign(other-h.score);if(v>0)w++;else if(v<0)l++;else t++;return {no:h.no,a:h.score,b:other,v,lead:w-l}});return {w,l,t,rows};}
function dream(ms){return ms[0].holes.map((h,i)=>{const score=Math.min(...ms.map(m=>m.holes[i].score));return {no:h.no,score,players:ms.filter(m=>m.holes[i].score===score).map(m=>m.player)}});}
function character(p,ms){const g=root.Golf;const dims=[['avgDistance','🚀 장타 공격형',true],['fir','🎯 페어웨이 스나이퍼',true],['gir','⛳ 그린 헌터',true],['double','🛡️ 철벽 수비형',false],['three','🪄 퍼팅 방어형',false],['birdie','🔥 버디 사냥꾼',true],['backDelta','⚡ 후반 강자',false],['parStreak','🏔️ 파 행진형',true]];const ranked=dims.map(([key,label,up])=>({key,label,v:g.percentile(p[key],ms.map(x=>x[key]),up)})).filter(x=>x.v!==null).sort((a,b)=>b.v-a.v);if(!ranked.length)return {label:'분석 표본 부족',v:null};if(ranked[0].v<65)return {label:'🌱 균형 탐색형',v:ranked[0].v};return ranked[0];}

const awardDefs=[
 ['score','🏆','스코어 챔피언','score','상대타수 최저','total',false,'타'],
 ['distance','🚀','장타왕','shot','평균 티샷 거리 최고','avgDistance',true,'m',m=>m.avgDistance>0],
 ['fairway','🎯','페어웨이 스나이퍼','shot','페어웨이 적중률 최고','fir',true,'%'],
 ['green','⛳','그린 헌터','shot','그린 적중률 최고','gir',true,'%'],
 ['birdie','🔥','버디 사냥꾼','score','버디 이하 홀 최다','birdies',true,'홀',null,true],
 ['eagle','🦅','이글 헌터','score','이글 이하 홀 최다','eagles',true,'홀',null,true],
 ['par','🏔️','파 세이브 마스터','score','파 이하 비율 최고','parSave',true,'%'],
 ['puttcount','🏌️','퍼트 절약왕','putt','총 퍼트 수 최저 (그린 도달 조건 미보정)','putts',false,'타'],
 ['scramble','🔧','리커버리 마스터','shot','스크램블링 근사 최고 · 기회 3홀 이상','scramble',true,'%',m=>m.proxy&&m.nonGirN>=3],
 ['back','⚡','후반 스퍼트','streak','후반 개선 타수 최고','backDelta',false,'타',null,true],
 ['parstreak','🔗','파 행진왕','streak','연속 파 이하 최다','parStreak',true,'홀',null,true],
 ['birdstreak','✨','버디 연속왕','streak','연속 버디 이하 최다','birdStreak',true,'홀',null,true],
 ['recovery','🔄','위기 극복왕','streak','보기 이후 파 이하 회복률 최고 · 기회 3홀 이상','recovery',true,'%',m=>m.recoveryN>=3,true],
 ['par3','🎯','숏홀 챔피언','score','Par 3 홀당 평균 상대타수 최저','parAvg',false,'타/홀',null,false,0],
 ['par4','🏌️','미들홀 챔피언','score','Par 4 홀당 평균 상대타수 최저','parAvg',false,'타/홀',null,false,1],
 ['par5','🚀','롱홀 챔피언','score','Par 5 홀당 평균 상대타수 최저','parAvg',false,'타/홀',null,false,2]
];
function awards(ms){
 return awardDefs.map(([id,icon,title,group,rule,key,up,unit,eligible,positive,index])=>{
  const raw=m=>index===undefined?m[key]:m[key]?.[index];
  const pool=ms.filter(m=>Number.isFinite(raw(m))&&(!eligible||eligible(m))).map(m=>({player:m.player,value:raw(m),opportunities:id==='recovery'?m.recoveryN:id==='scramble'?m.nonGirN:null}));
  const sorted=pool.slice().sort((a,b)=>(up?b.value-a.value:a.value-b.value)||a.player.localeCompare(b.player,'ko'));
  const n=sorted.length;
  const rows=n>=3?sorted.map((r,i)=>({...r,rank:1+sorted.filter(x=>up?x.value>r.value:x.value<r.value).length})).filter(r=>!positive||(up?r.value>0:r.value<0)):[];
  const podium=rows.filter(r=>r.rank<=3), winners=podium.filter(r=>r.rank===1).length;
  const frequencies=new Map();for(const r of pool)frequencies.set(r.value,(frequencies.get(r.value)||0)+1);
  const maxFrequency=Math.max(0,...frequencies.values());
  const reason=n<3?'유효 표본 3명 미만':!rows.length?'달성 기록 없음':frequencies.size<2?'전원 동일 기록':winners>=3&&winners/n>0.2?'공동 1위 과다':n>=5&&maxFrequency/n>=0.8?'동일 기록 80% 이상':n>=5&&podium.length>3&&podium.length/n>0.6?'TOP 3 집중 과다':null;
  return {id,icon,title,group,rule,unit,n,rows,podium:reason?[]:podium,reason};
 });
}
function playerAwards(p,awards){return awards.flatMap(a=>a.podium.filter(r=>r.player===p).map(r=>({...r,id:a.id,icon:a.icon,title:a.title,unit:a.unit,n:a.n,rule:a.rule}))).sort((a,b)=>a.rank-b.rank||a.title.localeCompare(b.title,'ko'));}
root.Fun={extras,match,dream,character,awards,playerAwards};if(typeof module!=='undefined')module.exports=root.Fun;
})(typeof globalThis==='undefined'?this:globalThis);

