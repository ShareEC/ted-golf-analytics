(function(root){'use strict';
const num=x=>typeof x==='number'&&Number.isFinite(x)?x:(typeof x==='string'&&x.trim()!==''&&Number.isFinite(Number(x))?Number(x):null);
const mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:null;
const sd=a=>a.length>1?Math.sqrt(a.reduce((s,x)=>s+(x-mean(a))**2,0)/(a.length-1)):null;
const pct=(a,b)=>b?100*a/b:null;
const validRate=x=>{const n=num(x);return n!==null&&n>=0&&n<=100?n:null};
const safeId=x=>typeof x==='string'&&x.trim()&&x.length<=100;
function validate(r){if(!r||!safeId(r.player)||!safeId(r.roundKey)||!Array.isArray(r.holes)||r.holes.length!==18)throw Error('라운드 식별자 또는 18홀 데이터 오류');
 const seen=new Set();const holes=r.holes.map(h=>{const [no,par,score,putts]=[h.no,h.par,h.score,h.putts].map(num);if(![no,par,score,putts].every(Number.isInteger)||no<1||no>18||seen.has(no)||![3,4,5].includes(par)||par+score<1||putts<0||putts>par+score)throw Error('홀 데이터 검증 실패');seen.add(no);return {no,par,score,putts}}).sort((a,b)=>a.no-b.no);
 const d=num(r.avgDistance);return {player:r.player,roundKey:r.roundKey,date:typeof r.date==='string'?r.date:'',officialRank:num(r.officialRank),avgDistance:d!==null&&d>=0?d:null,fir:validRate(r.fir),gir:validRate(r.gir),holes};}
function dataset(x){if(!x||x.schemaVersion!==1||!['demo','best','history'].includes(x.kind)||!safeId(x.eventName)||!safeId(x.courseKey)||!Array.isArray(x.rounds)||!x.rounds.length)throw Error('정규화 JSON 형식 오류');const rounds=x.rounds.map(validate), keys=new Set(), players=new Set(); const pars=rounds[0].holes.map(h=>h.par).join(',');for(const r of rounds){let k=JSON.stringify([r.player,r.roundKey]);if(keys.has(k)||r.holes.map(h=>h.par).join(',')!==pars)throw Error('중복 라운드 또는 다른 코스');if(x.kind==='best'&&players.has(r.player))throw Error('best 모드는 선수당 1개');if(x.kind==='history'&&!Number.isFinite(Date.parse(r.date)))throw Error('이력 날짜 오류');keys.add(k);players.add(r.player)}return {schemaVersion:1,kind:x.kind,eventName:x.eventName,courseKey:x.courseKey,rounds};}
function metric(r){const h=r.holes,n=h.length, total=h.reduce((a,b)=>a+b.score,0), putts=h.reduce((a,b)=>a+b.putts,0), count=f=>h.filter(f).length, g=h.filter(x=>x.par+x.score-x.putts<=x.par-2), ng=h.filter(x=>!g.includes(x)), proxy=r.gir!==null&&Math.abs(pct(g.length,n)-r.gir)<=1;
 const front=h.slice(0,9).reduce((s,x)=>s+x.score,0),back=total-front;return {...r,total,strokes:h.reduce((s,x)=>s+x.par+x.score,0),putts,avgPutts:putts/n,parSave:pct(count(x=>x.score<=0),n),birdie:pct(count(x=>x.score<=-1),n),double:pct(count(x=>x.score>=2),n),three:pct(count(x=>x.putts>=3),n),puttCounts:[0,1,2,3].map(i=>count(x=>i===3?x.putts>=3:x.putts===i)),front,back,backDelta:back-front,parAvg:[3,4,5].map(p=>mean(h.filter(x=>x.par===p).map(x=>x.score))),proxy,conversion:proxy?pct(g.filter(x=>x.score<=-1).length,g.length):null,scramble:proxy?pct(ng.filter(x=>x.score<=0).length,ng.length):null,girN:g.length,nonGirN:ng.length,girPutts:proxy?mean(g.map(x=>x.putts)):null,nonGirPutts:proxy?mean(ng.map(x=>x.putts)):null,savable:h.reduce((s,x)=>s+Math.max(0,x.putts-2),0)};}
function percentile(v,values,up=true){const a=values.filter(x=>x!==null&&Number.isFinite(x));if(v===null||!Number.isFinite(v)||a.length<3)return null;return 100*(a.filter(x=>up?x<v:x>v).length+0.5*a.filter(x=>x===v).length)/a.length;}
const axes=[['avgDistance','티샷 거리',true],['fir','FIR',true],['gir','GIR',true],['scramble','스크램블링(근사)',true],['three','3퍼트 억제',false],['double','더블+ 억제',false]];
function latest(ds){const map=new Map();for(const r of ds.rounds){const old=map.get(r.player);if(!old||Date.parse(r.date)>Date.parse(old.date))map.set(r.player,r)}return [...map.values()].map(metric);}
function course(m){return Array.from({length:18},(_,i)=>{let h=m.map(r=>r.holes[i]);return {no:i+1,par:h[0].par,avg:mean(h.map(x=>x.score)),birdie:pct(h.filter(x=>x.score<=-1).length,h.length),double:pct(h.filter(x=>x.score>=2).length,h.length),best:Math.min(...h.map(x=>x.score)),n:h.length}})}
function histories(ds,player){return ds.rounds.filter(r=>r.player===player).sort((a,b)=>Date.parse(a.date)-Date.parse(b.date)).map(metric)}

/* Compare the selected representative round with OTHER valid players, not itself. */
function insights(p,players){
 const peers=players.filter(x=>x.player!==p.player),minPeers=2;
 const defs=[['total','상대타수',false,'타'],['avgDistance','평균 티샷 거리',true,'m'],['fir','FIR',true,'%p'],['gir','GIR',true,'%p'],['parSave','파 이하 비율',true,'%p'],['three','3퍼트 이상 비율',false,'%p'],['double','더블보기 이상 비율',false,'%p'],['scramble','스크램블링 근사',true,'%p'],['putts','총 퍼트',false,'타']];
 const comparison=defs.map(([key,label,up,unit])=>{
  const values=peers.map(x=>x[key]).filter(Number.isFinite),v=Number.isFinite(p[key])?p[key]:null,avg=values.length>=minPeers?mean(values):null;
  const delta=v!==null&&avg!==null?v-avg:null;
  return {key,label,unit,up,value:v,avg,delta,n:values.length,advantage:delta===null?null:(up?delta:-delta),percentile:percentile(v,players.map(x=>x[key]),up)};
 });
 const comparable=comparison.filter(x=>x.percentile!==null&&x.advantage!==null);
 const strengths=comparable.filter(x=>x.advantage>0&&x.percentile>=60).sort((a,b)=>b.percentile-a.percentile).slice(0,3);
 const weaknesses=comparable.filter(x=>x.advantage<0&&x.percentile<=40).sort((a,b)=>a.percentile-b.percentile).slice(0,3);
 const rows=p.holes.map(h=>{const others=peers.map(x=>x.holes.find(y=>y.no===h.no)).filter(x=>x&&x.par===h.par&&Number.isFinite(x.score)),avg=others.length>=minPeers?mean(others.map(x=>x.score)):null;return {no:h.no,par:h.par,score:h.score,putts:h.putts,avg,n:others.length,delta:avg===null?null:h.score-avg,extraPutts:Math.max(0,h.putts-2)};});
 const worst=rows.filter(h=>h.delta!==null&&h.delta>1e-9).sort((a,b)=>b.delta-a.delta||a.no-b.no).slice(0,3);
 const best=rows.filter(h=>h.delta!==null&&h.delta< -1e-9).sort((a,b)=>a.delta-b.delta||a.no-b.no).slice(0,3);
 const parGroups=[3,4,5].map(par=>{const hs=rows.filter(h=>h.par===par),valid=hs.length&&hs.every(h=>h.delta!==null);return {par,n:hs.length,value:mean(hs.map(h=>h.score)),avg:valid?mean(hs.map(h=>h.avg)):null,delta:valid?mean(hs.map(h=>h.delta)):null};});
 const puttSave=rows.reduce((n,h)=>n+h.extraPutts,0),bigHoles=rows.filter(h=>h.score>=2).sort((a,b)=>b.score-a.score||a.no-b.no);
 return {peerCount:peers.length,comparison,strengths,weaknesses,rows,worst,best,parGroups,puttSave,bigHoles};
}
// Counts are exclusive categories within one representative scorecard per player.
function consistency(p,players){
 const scores=p.holes.map(h=>h.score),peers=players.filter(x=>x.player!==p.player);
 const losses=peers.length>=2?p.holes.map((h,i)=>Math.max(0,h.score-mean(peers.map(x=>x.holes[i].score)))):null;
 const total=losses?.reduce((a,b)=>a+b,0)??null;
 return {spread:sd(scores),loss:total,top3:total>0?100*losses.slice().sort((a,b)=>b-a).slice(0,3).reduce((a,b)=>a+b,0)/total:null};
}
function scoreDistribution(players){
 if(!Array.isArray(players)||!players.length)return [];
 return Array.from({length:18},(_,i)=>{const scores=players.map(p=>p.holes[i].score),counts=[scores.filter(n=>n<=-2).length,scores.filter(n=>n===-1).length,scores.filter(n=>n===0).length,scores.filter(n=>n===1).length,scores.filter(n=>n>=2).length];return {no:i+1,n:scores.length,counts,spread:sd(scores)};});
}
root.Golf={consistency,scoreDistribution,insights,num,mean,sd,pct,validate,dataset,metric,percentile,axes,latest,course,histories};if(typeof module!=='undefined')module.exports=root.Golf;
})(typeof globalThis==='undefined'?this:globalThis);

