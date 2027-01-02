(function(root){'use strict';
function challenges(p){return [
 ['clean','철벽 방어','더블보기 이상 0홀',p.holes.filter(h=>h.score>=2).length,0,false,'홀'],
 ['putt','퍼팅 무실수','3퍼트 이상 0홀',p.holes.filter(h=>h.putts>=3).length,0,false,'홀'],
 ['par','파 세이버','파 이하 12홀 이상',p.holes.filter(h=>h.score<=0).length,12,true,'홀'],
 ['bird','버디 사냥','버디 이하 3홀 이상',p.birdies,3,true,'홀'],
 ['streak','파 행진','연속 파 이하 5홀 이상',p.parStreak,5,true,'홀'],
 ['back','후반 스퍼트','후반이 전반보다 3타 이상 적음',-p.backDelta,3,true,'타'],
 ['eagle','이글 포착','이글 이하 1홀 이상',p.eagles,1,true,'홀'],
 ['score','한 자릿수 오버파','상대타수 +9 이하',p.total,9,false,'타'],
 ['gir','그린 정복','GIR 66.6% 이상',p.gir,66.6,true,'%'],
 ['fir','페어웨이 정복','FIR 70% 이상',p.fir,70,true,'%']
 ].map(([id,title,rule,value,target,up,unit])=>({id,title,rule,value,target,unit,done:Number.isFinite(value)?(up?value>=target:value<=target):null}));}
function similar(p,ms){const pv=cardRating(p,ms).dimensions;return ms.filter(m=>m.player!==p.player).map(m=>{const mv=cardRating(m,ms).dimensions,dif=pv.flatMap((v,i)=>v.score!==null&&mv[i].score!==null?[(v.score-mv[i].score)**2]:[]);return {player:m.player,n:dif.length,score:dif.length===pv.length?100-Math.sqrt(dif.reduce((a,b)=>a+b,0)/dif.length):null};}).filter(x=>x.score!==null).sort((a,b)=>b.score-a.score||a.player.localeCompare(b.player));}

function cardRating(p,players){
 const G=root.Golf;
 const defs=[['tee','티샷',[['avgDistance',true],['fir',true]]],['approach','어프로치',[['gir',true]]],['putting','퍼팅',[['avgPutts',false],['three',false]]],['scoring','스코어 관리',[['parSave',true],['double',false]]]];
 const dimensions=defs.map(([key,label,metrics])=>{const parts=metrics.map(([field,up])=>{const values=players.map(m=>m[field]).filter(v=>Number.isFinite(v)&&(field!=='avgDistance'||v>0)),value=field==='avgDistance'&&!(p[field]>0)?null:p[field];return {field,n:values.length,score:G.percentile(value,values,up)}});return {key,label,parts,n:Math.min(...parts.map(x=>x.n)),score:parts.every(x=>x.score!==null)?G.mean(parts.map(x=>x.score)):null}});
 const valid=dimensions.filter(d=>d.score!==null).length;
 return {dimensions,valid,overall:valid===dimensions.length?G.mean(dimensions.map(d=>d.score)):null};
}

/* All ranks below are calculated sample ranks, not official tournament ranks. */
function individualRankings(players,awards){
 const rows=players.map(p=>{const titles=root.Fun.playerAwards(p.player,awards),medals=[1,2,3].map(rank=>titles.filter(t=>t.rank===rank).length),ch=challenges(p),eligible=ch.filter(t=>t.done!==null).length,done=ch.filter(t=>t.done===true).length;return {player:p.player,medals,titleCount:titles.length,eligible,done,challengeRank:null};});
 const order=(a,b)=>a.player.localeCompare(b.player,'ko',{numeric:true});
 const ranked=(list,compare)=>{const sorted=list.slice().sort((a,b)=>compare(a,b)||order(a,b));return sorted.map((r,i)=>({...r,rank:i===0?1:compare(r,sorted[i-1])===0?1+sorted.filter(x=>compare(x,r)<0).length:i+1}));};
 const medalCompare=(a,b)=>b.medals[0]-a.medals[0]||b.medals[1]-a.medals[1]||b.medals[2]-a.medals[2];
 const titles=ranked(rows.filter(r=>r.titleCount>0),medalCompare);
 const challenge=ranked(rows.filter(r=>r.eligible===10),(a,b)=>b.done-a.done);
 return {titles,challenge,rows};
}
// R17: graph geometry model. Missing months always break segments, including a failed card.
function seasonTrend(rows,key,betterHigh=false){
 const points=rows.map((r,i)=>({index:i,label:r.label,value:Number.isFinite(r[key])?r[key]:null}));
 const values=points.map(p=>p.value).filter(Number.isFinite);
 if(!values.length)return {points,segments:[],ticks:[],min:null,max:null,betterHigh};
 const lo=Math.min(...values),hi=Math.max(...values);
 const step=Math.max(1,Math.ceil((hi-lo||2)/2));
 let min=Math.floor(lo/step)*step,max=Math.ceil(hi/step)*step;
 if(min===max){min-=step;max+=step;}
 if(key==='rank'||key==='putts'||key==='distance')min=Math.max(key==='rank'?1:0,min);
 if(max<=min)max=min+step;
 const ticks=[min,max];if(max-min>=2){const mid=Math.round((min+max)/2);if(mid>min&&mid<max)ticks.splice(1,0,mid);}
 const segments=[];for(let i=1;i<points.length;i++)if(points[i-1].value!==null&&points[i].value!==null)segments.push([i-1,i]);
 return {points,segments,ticks,min,max,betterHigh};
}
function holeRanking(players,no){
 if(!Number.isInteger(no)||no<1||no>18)return [];
 const rows=players.flatMap(p=>{const h=p.holes.find(h=>h.no===no);return h&&Number.isFinite(h.score)?[{player:p.player,score:h.score,par:h.par,putts:h.putts}]:[];});
 return rows.sort((a,b)=>a.score-b.score||a.player.localeCompare(b.player,'ko',{numeric:true})).map(r=>({...r,rank:1+rows.filter(x=>x.score<r.score).length}));
}
function signatureHoles(p,players){
 if(players.length<3)return [];
 return p.holes.flatMap(h=>{const list=holeRanking(players,h.no),own=list.find(r=>r.player===p.player),others=list.filter(r=>r.player!==p.player);if(!own||others.length<2||others.some(r=>r.par!==h.par))return [];const avg=root.Golf.mean(others.map(r=>r.score)),advantage=avg-h.score;return advantage>1e-9?[{no:h.no,par:h.par,score:h.score,rank:own.rank,n:list.length,avg,advantage}]:[];}).sort((a,b)=>a.rank-b.rank||b.advantage-a.advantage||a.no-b.no).slice(0,3);
}
function simulateRank(p,players,saving){
 const others=players.filter(m=>m.player!==p.player&&Number.isFinite(m.total)).map(m=>m.total).sort((a,b)=>a-b);
 const maxSaving=Math.max(0,p.strokes-18);
 const n=Math.min(maxSaving,Math.max(0,Number.isFinite(saving)?Math.trunc(saving):0)),score=p.total-n;
 const rankAt=v=>1+others.filter(x=>x<v).length;
 const current=rankAt(p.total),rank=rankAt(score),ties=1+others.filter(x=>x===score).length;
 const goals=[1,3,5,10].filter(k=>k<=others.length+1).map(k=>{const threshold=others[k-1];const need=current<=k?0:Math.max(0,p.total-threshold);return {k,need,reachable:need<=maxSaving};});
 return {current,rank,score,saving:n,ties,n:others.length+1,goals,maxSaving};
}

/* Snapshot records contain display nicknames and derived results only. No raw API identifiers. */
function makeSnapshot(scope,ranking,players,awards,at){
 if(typeof scope!=='string'||!scope||!Number.isFinite(at)||!Array.isArray(ranking)||!ranking.length||ranking.length>500||ranking.length!==players.length)return null;
 const map=new Map(players.map(p=>[p.player,p])),seen=new Set(),rows=[];
 for(const r of ranking){
  const p=map.get(r.name);
  if(!p||typeof r.name!=='string'||!r.name.trim()||r.name.length>75||seen.has(r.name)||!Number.isInteger(r.rank)||r.rank<1||!Number.isInteger(r.score)||r.score!==p.total)return null;
  seen.add(r.name);rows.push({name:r.name,rank:r.rank,score:r.score,...(Number.isSafeInteger(r.roundCount)&&r.roundCount>0?{roundCount:r.roundCount}:{}),titles:root.Fun.playerAwards(r.name,awards).map(t=>[t.id,t.rank]).sort((a,b)=>a[0].localeCompare(b[0]))});
 }
 rows.sort((a,b)=>a.name.localeCompare(b.name,'ko')||(a.name<b.name?-1:a.name>b.name?1:0));
 return {scope,at,rows};
}
function validSnapshot(s){
 return !!s&&typeof s.scope==='string'&&s.scope.length>0&&s.scope.length<=300&&Number.isFinite(s.at)&&s.at>0&&s.at<=8640000000000000&&Array.isArray(s.rows)&&s.rows.length>0&&s.rows.length<=500&&new Set(s.rows.map(r=>r?.name)).size===s.rows.length&&s.rows.every(r=>r&&typeof r.name==='string'&&r.name.trim()&&r.name.length<=75&&Number.isInteger(r.rank)&&r.rank>0&&Number.isInteger(r.score)&&(r.roundCount===undefined||Number.isSafeInteger(r.roundCount)&&r.roundCount>0)&&Array.isArray(r.titles)&&r.titles.length<=18&&r.titles.every(t=>Array.isArray(t)&&typeof t[0]==='string'&&/^[a-z0-9]+$/.test(t[0])&&Number.isInteger(t[1])&&t[1]>=1&&t[1]<=3)&&new Set(r.titles.map(t=>t[0])).size===r.titles.length);
}
function appendSnapshot(history,next){
 if(!validSnapshot(next))return history.slice();
 const last=history.filter(s=>s.scope===next.scope).at(-1);
 if(last&&(next.at<=last.at||JSON.stringify(last.rows)===JSON.stringify(next.rows)&&!!last.participationVerified===!!next.participationVerified))return history.slice();
 return [...history,next].slice(-30);
}
function snapshotChanges(before,after){
 if(!validSnapshot(before)||!validSnapshot(after)||before.scope!==after.scope||before.at>=after.at)return null;
 const old=new Map(before.rows.map(r=>[r.name,r])),now=new Map(after.rows.map(r=>[r.name,r]));
 const joined=after.rows.filter(r=>!old.has(r.name)),missing=before.rows.filter(r=>!now.has(r.name));
 const changes=after.rows.flatMap(r=>{
  const p=old.get(r.name);if(!p)return [];
  const prior=new Map(p.titles),next=new Map(r.titles);
  const added=r.titles.filter(t=>!prior.has(t[0])),lost=p.titles.filter(t=>!next.has(t[0])),moved=r.titles.filter(t=>prior.has(t[0])&&prior.get(t[0])!==t[1]).map(t=>[t[0],prior.get(t[0]),t[1]]);
  const rankDelta=p.rank-r.rank,scoreDelta=p.score-r.score,oldRoundCount=p.roundCount??null,roundCount=r.roundCount??null,roundDelta=oldRoundCount!==null&&roundCount!==null?roundCount-oldRoundCount:null;
  return rankDelta||scoreDelta||roundDelta||added.length||lost.length||moved.length?[{name:r.name,oldRank:p.rank,rank:r.rank,rankDelta,oldScore:p.score,score:r.score,scoreDelta,...(roundDelta!==null?{oldRoundCount,roundCount,roundDelta}:{}),added,lost,moved}]:[];
 }).sort((a,b)=>Math.abs(b.scoreDelta)-Math.abs(a.scoreDelta)||Math.abs(b.rankDelta)-Math.abs(a.rankDelta)||a.name.localeCompare(b.name,'ko'));
 return {joined,missing,changes,rosterChanged:joined.length>0||missing.length>0};
}
function playerTimeline(history,scope,name){
 return history.filter(s=>s.scope===scope).map(s=>({at:s.at,row:s.rows.find(r=>r.name===name)||null}));
}

function teeGround(g){
 if(typeof g!=='string'||!g.trim())return 'unknown';
 if(/OB/i.test(g))return 'ob';
 if(/패널티|페널티|해저드/.test(g))return 'penalty';
 if(/드롭|드랍/.test(g))return 'drop';
 if(/벙커/.test(g))return 'bunker';
 if(/러프/.test(g))return 'rough';
 if(/페어웨이/.test(g))return 'fairway';
 if(/그린|홀인/.test(g))return 'green';
 if(/에이프런/.test(g))return 'apron';
 return 'unknown';
}
function teeAnalysis(rows,expected){
 const G=root.Golf;
 const normalized=rows.map(r=>({...r,category:r.status==='ok'?teeGround(r.ground):'unknown',validDistance:r.status==='ok'&&Number.isFinite(r.distance)&&r.distance>=2})).sort((a,b)=>a.no-b.no);
 const distances=normalized.filter(r=>r.validDistance).map(r=>r.distance);
 const outcomes=normalized.filter(r=>r.category!=='unknown');
 const categories=['fairway','green','apron','rough','bunker','ob','penalty','drop','unknown'].map(key=>({key,count:normalized.filter(r=>r.category===key).length}));
 const fw=outcomes.filter(r=>r.category==='fairway'),other=outcomes.filter(r=>r.category!=='fairway');
 const mean=G.mean(distances),sd=G.sd(distances),sorted=distances.slice().sort((a,b)=>a-b),mid=Math.floor(sorted.length/2);
 return {rows:normalized,expected,received:normalized.filter(r=>r.status==='ok').length,distanceN:distances.length,groundN:outcomes.length,mean,sd,min:distances.length?Math.min(...distances):null,max:distances.length?Math.max(...distances):null,median:sorted.length?sorted.length%2?sorted[mid]:(sorted[mid-1]+sorted[mid])/2:null,range:distances.length?Math.max(...distances)-Math.min(...distances):null,categories,fwRate:G.pct(fw.length,outcomes.length),risk:outcomes.filter(r=>['ob','penalty','drop'].includes(r.category)).length,fwN:fw.length,otherN:other.length,fwScore:fw.length>=2?G.mean(fw.map(r=>r.score)):null,otherScore:other.length>=2?G.mean(other.map(r=>r.score)):null};
}

/* Shot order follows the returned array as used by the original public shot map.
 * Distance is achieved shot distance, never assumed to be target distance or carry.
 * A green attack is a descriptive candidate, not a verified club or intended target. */
function approachAnalysis(rows,expected){
 const G=root.Golf,starts=['fairway','rough','bunker','apron'],terminal=['green','holeout'];
 const ground=g=>{const t=typeof g==='string'?g.trim():'';if(t==='그린')return 'green';if(t==='홀인')return 'holeout';if(/컨시드|더블파|그린|홀인/.test(t)&&!(/에이프런/.test(t)))return 'unknown';return teeGround(t);};
 const shots=[],par3=[],seconds=[],holeRows=[];let unknown=0,excluded=0;
 for(const h of rows){
  const list=h.status==='ok'&&Array.isArray(h.shots)?h.shots:[],candidates=[];
  const describe=(i,from)=>{const s=list[i],to=ground(s.ground),distance=Number.isFinite(s.distance)&&s.distance>=2?s.distance:null;return {no:h.no,par:h.par,score:h.score,index:i+1,from,to,distance,hit:to==='unknown'||to==='drop'?null:terminal.includes(to)};};
  if(h.par===3){
   const row=list.length?describe(0,'tee'):null;
   par3.push({no:h.no,score:h.score,status:h.status,reason:h.reason||'',shot:row});
  }
  if(h.par>=4&&list.length>=2){
   const from=ground(list[0].ground);
   if(starts.includes(from)){const row=describe(1,from);if(row.to!=='drop')seconds.push(row);}
  }
  for(let i=1;i<list.length;i++){
   const from=ground(list[i-1].ground);
   if(!starts.includes(from)){excluded++;continue;}
   const row=describe(i,from);
   if(row.to==='drop'){excluded++;continue;}
   if(row.hit===null)unknown++;
   shots.push(row);candidates.push(row);
  }
  holeRows.push({no:h.no,par:h.par,score:h.score,status:h.status,reason:h.reason||'',candidates:candidates.length,known:candidates.filter(x=>x.hit!==null).length,hits:candidates.filter(x=>x.hit===true).length});
 }
 const summarize=list=>{const valid=list.filter(x=>x.hit!==null);const hits=valid.filter(x=>x.hit===true).length;return {count:list.length,n:valid.length,hits,rate:G.pct(hits,valid.length)};};
 const bands=[[2,30,'2–30m 미만'],[30,70,'30–70m 미만'],[70,100,'70–100m 미만'],[100,150,'100–150m 미만'],[150,200,'150–200m 미만'],[200,Infinity,'200m 이상']].map(([min,max,label])=>({label,...summarize(shots.filter(x=>x.distance!==null&&x.distance>=min&&x.distance<max))}));
 const lies=starts.map(key=>({key,...summarize(shots.filter(x=>x.from===key))}));
 const par3Known=par3.flatMap(h=>h.shot&&h.shot.to!=='drop'?[h.shot]:[]);
 return {expected,received:rows.filter(h=>h.status==='ok').length,shots,summary:summarize(shots),bands,lies,seconds,second:summarize(seconds),par3,par3Summary:summarize(par3Known),unknown,excluded,distanceUnknown:shots.filter(x=>x.distance===null).length,holeRows};
}

function puttingSummary(p,players){
 const G=root.Golf,h=p.holes,peers=players.filter(x=>x.player!==p.player),counts=[0,1,2,3].map(n=>h.filter(x=>n===3?x.putts>=3:x.putts===n).length),total=h.reduce((a,b)=>a+b.putts,0);
 const groups=[3,4,5].map(par=>{const a=h.filter(x=>x.par===par);return {par,n:a.length,avg:G.mean(a.map(x=>x.putts)),three:a.filter(x=>x.putts>=3).length};});
 const split=h=>({n:h.length,total:h.reduce((a,b)=>a+b.putts,0),three:h.filter(x=>x.putts>=3).length});
 const gir=h.filter(x=>x.par+x.score-x.putts<=x.par-2),non=h.filter(x=>!gir.includes(x));
 const peerMean=peers.length>=2?G.mean(peers.map(x=>x.putts)):null;
 const holes=h.map(x=>{const a=peers.flatMap(r=>r.holes.filter(y=>y.no===x.no&&y.par===x.par).map(y=>y.putts)),avg=a.length>=2?G.mean(a):null;return {...x,peerAvg:avg,delta:avg===null?null:x.putts-avg};});
 const cap2=h.reduce((s,x)=>s+Math.max(0,x.putts-2),0),cap3=h.reduce((s,x)=>s+Math.max(0,x.putts-3),0);
 return {total,avg:G.mean(h.map(x=>x.putts)),counts,threeRate:G.pct(counts[3],h.length),oneRate:G.pct(counts[1],h.length),front:split(h.filter(x=>x.no<=9)),back:split(h.filter(x=>x.no>9)),groups,peerMean,peerN:peers.length,peerDelta:peerMean===null?null:total-peerMean,holes,cap2,cap3,proxy:p.proxy===true,gir:p.proxy===true?{n:gir.length,avg:G.mean(gir.map(x=>x.putts))}:null,nonGir:p.proxy===true?{n:non.length,avg:G.mean(non.map(x=>x.putts))}:null};
}
function puttingShots(rows,expected){
 const G=root.Golf,shots=[],holes=[];
 for(const h of rows){
  const list=h.status==='ok'&&Array.isArray(h.shots)?h.shots:[],candidates=[];
  const text=x=>typeof x?.ground==='string'?x.ground.trim():'';
  let reason=h.status==='error'?h.reason||'조회 실패':!list.length?'기록 없음':'';
  // Strict observed sequence: exact green predecessor, green or hole-in destination,
  // positive recorded movement, terminal hole-in, and count matches scorecard.
  if(!reason){
   for(let i=1;i<list.length;i++){
    if(text(list[i-1])!=='그린')continue;
    const to=text(list[i]);if(!['그린','홀인'].includes(to)){reason='그린 이후 결과 불명확';break;}
    if(!Number.isFinite(list[i].distance)||list[i].distance<=0){reason='퍼트 이동 거리 미확인';break;}
    candidates.push({no:h.no,index:i+1,distance:list[i].distance,hit:to==='홀인'});
   }
   if(!reason&&list.some(s=>/컨시드|더블파|드롭|드랍|OB|패널티|페널티|해저드/i.test(text(s))))reason='컨시드·페널티 등 포함';
   if(!reason&&(text(list.at(-1))!=='홀인'||list.slice(0,-1).some(x=>text(x)==='홀인')))reason='명시적 홀인 순서 불일치';
   if(!reason&&(candidates.length!==h.putts||candidates.some((s,i)=>s.hit&&i!==candidates.length-1)||(candidates.length&&!candidates.at(-1).hit)))reason='스코어카드 퍼트 수/순서 불일치';
   if(!reason&&candidates.length&&candidates.some((s,i)=>i>0&&s.index!==candidates[i-1].index+1))reason='퍼트 후보 연속성 불일치';
  }
  const accepted=!reason;
  if(accepted)shots.push(...candidates);
  holes.push({no:h.no,putts:h.putts,accepted,reason:reason||'일치',first:accepted&&candidates.length?candidates[0].distance:null,firstHit:accepted&&candidates.length?candidates[0].hit:null});
 }
 const first=holes.filter(h=>h.first!==null),bands=[[0,1,'1m 미만'],[1,2,'1–2m 미만'],[2,3,'2–3m 미만'],[3,5,'3–5m 미만'],[5,10,'5–10m 미만'],[10,Infinity,'10m 이상']].map(([lo,hi,label])=>{const a=shots.filter(s=>s.distance>=lo&&s.distance<hi);return {label,n:a.length,holed:a.filter(s=>s.hit).length};});
 return {expected,received:rows.filter(h=>h.status==='ok').length,accepted:holes.filter(h=>h.accepted).length,holes,shots,bands,firstN:first.length,firstMean:G.mean(first.map(h=>h.first)),firstHits:first.filter(h=>h.firstHit).length,holed:shots.filter(s=>s.hit).length};
}

/* Descriptive comparison, not strokes gained or a causal diagnosis. */
function personalReport(p,players,details={}){
 const G=root.Golf,peers=players.filter(x=>x.player!==p.player),ins=G.insights(p,players),rating=cardRating(p,players),putt=puttingSummary(p,players);
 const comp=ins.comparison.map(x=>x.key==='avgDistance'&&!(p.avgDistance>0)?{...x,value:null,avg:null,delta:null,advantage:null,percentile:null,n:peers.filter(r=>r.avgDistance>0).length}:x.key==='avgDistance'?(()=>{const values=peers.map(r=>r.avgDistance).filter(v=>Number.isFinite(v)&&v>0),avg=values.length>=2?G.mean(values):null;return {...x,avg,n:values.length,delta:avg===null?null:p.avgDistance-avg,advantage:avg===null?null:p.avgDistance-avg,percentile:rating.dimensions[0].score};})():x);
 const eligible=comp.filter(x=>x.advantage!==null&&x.percentile!==null);
 const strengths=eligible.filter(x=>x.advantage>0&&x.percentile>=60).sort((a,b)=>b.percentile-a.percentile).slice(0,3);
 const weaknesses=eligible.filter(x=>x.advantage<0&&x.percentile<=40).sort((a,b)=>a.percentile-b.percentile).slice(0,3);
 const rows=p.holes.map(h=>{const other=peers.map(x=>x.holes.find(y=>y.no===h.no&&y.par===h.par)).filter(Boolean),n=other.length,avg=n>=2?G.mean(other.map(x=>x.score)):null,avgPutt=n>=2?G.mean(other.map(x=>x.putts)):null;
  const delta=avg===null?null:h.score-avg,puttDelta=avgPutt===null?null:h.putts-avgPutt,nonPuttDelta=delta===null?null:delta-puttDelta;
  return {...h,n,avg,delta,puttDelta,nonPuttDelta,extraPutts:Math.max(0,h.putts-2)};
 });
 const comparable=rows.every(h=>h.delta!==null),sum=key=>comparable?rows.reduce((s,h)=>s+h[key],0):null;
 const losses=rows.filter(h=>h.delta!==null&&h.delta>1e-9).sort((a,b)=>b.delta-a.delta||a.no-b.no).slice(0,5);
 const big=rows.filter(h=>h.score>=2).sort((a,b)=>b.score-a.score||a.no-b.no);
 const candidates=[],weak=key=>weaknesses.some(x=>x.key===key),metric=key=>comp.find(x=>x.key===key);
 // Priority order is an explicit coaching heuristic, not an estimated stroke value.
 if(putt.cap2>0)candidates.push({id:'putt',label:'3퍼트 이상 줄이기',reason:putt.counts[3]+'홀 · 최대 2퍼트 가정 '+putt.cap2+'타 절감',action:'거리감과 짧은 퍼트 반복 연습. 첫 퍼트 목표는 다음 퍼트를 쉽게 만드는 것.'});
 if(big.length)candidates.push({id:'risk',label:'큰 스코어 방지',reason:'더블보기 이상 '+big.length+'홀 ('+big.slice(0,3).map(h=>h.no+'H').join(', ')+')',action:'해당 홀 스코어카드와 샷 기록을 확인하고 안전한 목표 지점 및 무리한 복구 샷 회피를 연습.'});
 if(weak('fir'))candidates.push({id:'tee',label:'티샷 정확도 개선',reason:'FIR 백분위 '+Math.round(metric('fir').percentile),action:'티샷 목표 폭을 정하고 방향성과 안정적인 구질을 우선 연습.'});
 if(weak('gir'))candidates.push({id:'approach',label:'그린 공략 개선',reason:'GIR 백분위 '+Math.round(metric('gir').percentile),action:'그린 중앙 목표와 거리 구간별 샷 일관성 연습.'});
 if(weak('avgDistance'))candidates.push({id:'distance',label:'티샷 거리 효율 확인',reason:'비거리 백분위 '+Math.round(metric('avgDistance').percentile),action:'정확도 저하 없이 정타와 볼스피드 효율을 확인.'});
 if(!putt.cap2&&weak('putts'))candidates.push({id:'putt',label:'퍼팅 효율 점검',reason:'총 퍼트 백분위 '+Math.round(metric('putts').percentile),action:'그린 도달 위치와 퍼트 수를 함께 확인. 퍼트 수만으로 기술 원인을 단정하지 않음.'});
 const rank=simulateRank(p,players,0),puttRank=simulateRank(p,players,putt.cap2);
 const goal=rank.goals.filter(g=>g.need>0&&g.reachable).sort((a,b)=>b.k-a.k)[0]||null;
 const t=details.tee||null,a=details.approach||null,u=details.putting||null;
 return {rating,comp,strengths,weaknesses,rows,losses,big,peerCount:peers.length,delta:sum('delta'),puttDelta:sum('puttDelta'),nonPuttDelta:sum('nonPuttDelta'),priorities:candidates.slice(0,3),rank,puttRank,goal,putt,details:{tee:t,approach:a,putting:u}};
}

/* Numeric course calibration reference: original shot.html, blob
 * 4678b7eaa89ee9007bf819c55185b4796e105662. Image frame 351 x 541.
 * Reimplemented relative-vector projection; reference tee is explicitly selected,
 * never inferred from participant identity. Calibration accuracy is unverified. */
const shotCalibration=[{"matrix":[0.118678,-1.197816],"tee":[[175.9,463.2],[196.2,438.5],[221.2,375.7]],"adjust":[3.4,0.3,-0.75]},{"matrix":[0.852727,-0.11146],"tee":[[172.5,470.3],[186.6,447.8],[197.3,394.1]],"adjust":[-0.8,0.8,0.7,1.041]},{"matrix":[1.278924,-1.241206],"tee":[[173.5,462.5],[153.6,386.4],[175.6,285.4]],"adjust":[-0.1,-4.9,0.25]},{"matrix":[-1.139962,0.131296],"tee":[[171.9,469.7],[181.2,427.4],[263.3,362.5]],"adjust":[0.6,-6.2,-0.25,1.025]},{"matrix":[-0.8721,0.496004],"tee":[[172.5,467.5],[180.2,436.2],[192.3,339.7]],"adjust":[-0.8,-6.5,0.5]},{"matrix":[0.803205,-0.005841],"tee":[[172.5,472.4],[190.1,442],[202.5,407.1]],"adjust":[-1.7,2.9,0.1,1.057]},{"matrix":[1.258678,2.230127],"tee":[[173.3,476],[187.3,427.1],[209.1,327.8]],"adjust":[-0.6,2.6,4.5]},{"matrix":[-0.845314,-0.598353],"tee":[[173.4,474.8],[168.3,436.5],[168.6,408.9]],"adjust":[0.8,-4.5,-0.25,1.03]},{"matrix":[-0.945012,0.434801],"tee":[[173.2,471.5],[162,429.5],[151.6,359]],"adjust":[-1.5,-5.5,-0.25,1.036]},{"matrix":[-0.064099,-1.260145],"tee":[[174,467.4],[182.2,437.2],[172,380.6]],"adjust":[-3.2,-1.4,-0.25,1.005]},{"matrix":[0.949599,-0.116137],"tee":[[173.2,472.5],[172.5,445],[172.3,381.9]],"adjust":[-1.5,-3.9,0.75]},{"matrix":[-0.965347,0.194622],"tee":[[173.3,469.1],[164.7,447.7],[153.5,388.6]],"adjust":[1.8,-2.2,-0.4,1.026]},{"matrix":[-0.272703,-2.243336],"tee":[[174,463.1],[181.7,372.5],[192.5,315.4]],"adjust":[1.1,-5.5,0]},{"matrix":[1.189047,0.349253],"tee":[[172.5,471.6],[187.3,447.8],[202.4,405.9]],"adjust":[0,2,-1,1.055]},{"matrix":[0.73508,0.040597],"tee":[[172.5,472.4],[196.5,426.6],[202.1,407.6]],"adjust":[0.9,-0.2,8.5]},{"matrix":[1.898092,-0.113258],"tee":[[173.3,475.7],[187.3,427.1],[190.3,354.1]],"adjust":[-4.1,4.7,0,1.05]},{"matrix":[-0.407184,0.989036],"tee":[[173,471.2],[173.1,437],[198.6,374.5]],"adjust":[-2.2,-4.3,1,1.015]},{"matrix":[-0.604603,0.141647],"tee":[[172.7,466],[170.2,446.9],[180.8,425.9]],"adjust":[3.2,-5.9,-0.25]}];
function shotMapGeometry(no,shots,reference='black'){
 const c=shotCalibration[no-1],index=['black','white','red'].indexOf(reference);
 if(!Number.isInteger(no)||!c||[7,15].includes(no)||index<0||!Array.isArray(shots)||!shots.length)return null;
 const point=p=>Array.isArray(p)&&p.length===2&&p.every(x=>Number.isFinite(x)&&Math.abs(x)<=1e7);
 const origin=shots[0]?.teePosition;
 if(!point(origin))return null;
 const [a,b]=c.matrix,[ox,oy,deg,scale=1]=c.adjust;
 const anchor=c.tee[index].map((v,i)=>v+(index===0?[ox,oy][i]:0));
 const angle=deg*Math.PI/180,cs=Math.cos(angle)*scale,sn=Math.sin(angle)*scale;
 const pts=[{index:0,x:anchor[0],y:anchor[1],ground:'티',distance:null}];
 for(let i=0;i<shots.length;i++){
  const s=shots[i];if(!point(s.position)){pts.push(null);continue;}
  const dx=s.position[0]-origin[0],dy=s.position[1]-origin[1];
  const u=a*dx+b*dy,v=b*dx-a*dy;
  const x=anchor[0]+cs*u-sn*v,y=anchor[1]+sn*u+cs*v;
  pts.push(Number.isFinite(x)&&Number.isFinite(y)&&x>=0&&x<=351&&y>=0&&y<=541?{index:i+1,x,y,ground:s.ground,distance:s.distance}:null);
 }
 const segments=[];for(let i=1;i<pts.length;i++)if(pts[i-1]&&pts[i])segments.push({from:pts[i-1],to:pts[i]});
 return {points:pts.filter(Boolean),segments,expected:shots.length,valid:pts.filter(Boolean).length-1};
}

// Unknown courses: raw coordinates are kept separate from map coordinates.
function rawShotPoints(shots){
 const valid=p=>Array.isArray(p)&&p.length===2&&p.every(x=>Number.isFinite(x)&&Math.abs(x)<=1e7);
 if(!Array.isArray(shots)||!shots.length)return [];
 return [{index:0,position:shots[0]?.teePosition},...shots.map((s,i)=>({index:i+1,position:s.position,ground:s.ground,distance:s.distance}))].filter(p=>valid(p.position));
}
// Two independent points determine a similarity transform; a third non-collinear
// point checks rotation/reflection. No fit is accepted based on two points alone.
// Observed R-format map pixels are encoded in the fractional part of each numeric coordinate.
function decodeYardagePixel(value){
 if(!Number.isFinite(value)||value<0||value>1e7)return null;
 const digits=value.toFixed(4).split('.')[1];
 const pixel=Number(value>5000?digits.slice(1):digits.slice(0,3));
 return pixel>500?pixel-500:pixel;
}
function recordedShotGeometry(shots,courseId,no,expectedImage=null){
 if(!Array.isArray(shots)||!shots.length||!courseId)return null;
 const f=shots[0]?.mapFrame,tee=shots[0]?.teePosition;
 if(!f||f.courseId!==String(courseId)||f.hole!==no||f.width!==232||f.height!==357||!tee||
  typeof f.image!=='string'||!/^https:\/\/i\.gzcdn\.net\/images\/cc\/[A-Za-z0-9_/-]+\.(jpg|jpeg|png|webp)$/i.test(f.image))return null;
 if(expectedImage&&expectedImage!==f.image)return null;
 const same=(a,b)=>Array.isArray(a)&&Array.isArray(b)&&a.length===2&&b.length===2&&a.every((x,i)=>x===b[i]);
 if(shots.some(s=>{const m=s.mapFrame;return !m||m.courseId!==f.courseId||m.hole!==f.hole||m.image!==f.image||m.width!==f.width||m.height!==f.height||!same(m.cup,f.cup)||!same(s.teePosition,tee);}))return null;
 const project=p=>{if(!Array.isArray(p)||p.length!==2)return null;const [x,y]=p.map(decodeYardagePixel);return x!==null&&y!==null&&x>=0&&x<=f.width&&y>=0&&y<=f.height?{x:x/f.width*351,y:y/f.height*541}:null;};
 const start=project(tee),cup=project(f.cup);if(!start||!cup)return null;
 const pts=[{index:0,...start},...shots.map((s,i)=>{const p=project(s.position);return p?{index:i+1,...p,ground:s.ground,distance:s.distance}:null;})];
 const segments=[];for(let i=1;i<pts.length;i++)if(pts[i]&&pts[i-1])segments.push({from:pts[i-1],to:pts[i]});
 return {image:f.image,cup,points:pts.filter(Boolean),segments,expected:shots.length,valid:pts.filter(Boolean).length-1};
}
function calibrationCapture(eventId,course,shotRows,courseRows,courseStatus){
 const map=new Map((courseRows||[]).map(h=>[h.no,h]));
 const rows=Array.from({length:18},(_,i)=>{
  const no=i+1,r=shotRows.find(h=>h.no===no),m=map.get(no);
  return {no,par:r?.par??m?.par??null,status:r?.status??'not-requested',
   reason:r?.status==='error'&&/^(HTTP \d{3}|NETWORK\/CORS|TIMEOUT|JSON 오류|샷 응답 형식 미확인)$/.test(r.reason)?r.reason:null,
   map:m?{image:m.mapImage,black:m.black,white:m.white,coordinateCandidates:m.coordinateCandidates||{}}:null,
   shots:(r?.shots||[]).map((s,i)=>({index:i+1,teePosition:s.teePosition||null,position:s.position||null,distance:Number.isFinite(s.distance)?s.distance:null,ground:teeGround(s.ground)}))};
 });
 return {schemaVersion:1,purpose:'shot-map-calibration',eventId:String(eventId),courseId:course?.courseId||null,courseOrder:course?.courseOrder||null,courseStatus,coordinateUnits:'unverified',rows,coverage:{shotHoles:rows.filter(h=>h.shots.some(s=>s.position)).length,mapHoles:rows.filter(h=>h.map?.image).length,teeHoles:rows.filter(h=>h.shots.some(s=>s.teePosition)).length}};
}
function fitShotCalibration(pairs){
 if(!Array.isArray(pairs)||pairs.length<3)return {ok:false,reason:'need3'};
 const valid=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite);
 if(pairs.some(p=>!valid(p.raw)||!valid(p.map)||p.map[0]<0||p.map[0]>351||p.map[1]<0||p.map[1]>541))return {ok:false,reason:'invalid'};
 const [p,q,r]=pairs;
 const dx=q.raw[0]-p.raw[0],dy=q.raw[1]-p.raw[1],den=dx*dx+dy*dy;
 const ex=q.map[0]-p.map[0],ey=q.map[1]-p.map[1],mapLen=Math.hypot(ex,ey);
 const rx=r.raw[0]-p.raw[0],ry=r.raw[1]-p.raw[1],cross=Math.abs(dx*ry-dy*rx);
 if(den<1e-8||mapLen<25||cross/Math.sqrt(den)<.08*Math.sqrt(den))return {ok:false,reason:'degenerate'};
 const fits=[1,-1].map(flip=>{
  const a=(dx*ex+flip*dy*ey)/den,b=(dx*ey-flip*dy*ex)/den;
  const tx=p.map[0]-a*p.raw[0]+b*flip*p.raw[1],ty=p.map[1]-b*p.raw[0]-a*flip*p.raw[1];
  const f={a,b,flip,tx,ty};
  const error=Math.max(...pairs.slice(2).map(k=>{const [x,y]=projectShotCalibration(k.raw,f);return Math.hypot(x-k.map[0],y-k.map[1]);}));
  return {...f,error};
 }).sort((a,b)=>a.error-b.error);
 if(fits[0].error>12)return {ok:false,reason:'residual',error:fits[0].error};
 if(fits[1].error-fits[0].error<6)return {ok:false,reason:'ambiguous',error:fits[0].error};
 return {ok:true,...fits[0]};
}
function projectShotCalibration(raw,f){
 const [x,y]=raw;return [f.a*x-f.b*f.flip*y+f.tx,f.b*x+f.a*f.flip*y+f.ty];
}
// Reusable calibration uses tee-relative coordinates, not an assumed global origin.
function shotCalibrationKey(courseId,no,url,tee){
 if(!/^\d{1,20}$/.test(String(courseId))||!Number.isInteger(no)||no<1||no>18||
    typeof url!=='string'||!/^https:\/\/i\.gzcdn\.net\/images\/cc\/[A-Za-z0-9_/-]+\.(?:jpg|jpeg|png|webp)$/i.test(url)||!['black','white'].includes(tee))return null;
 return JSON.stringify([String(courseId),no,url,tee]);
}
function relativeCalibrationPairs(pairs){
 const tee=pairs.find(p=>p.index===0);
 if(!tee)return [];
 return [tee,...pairs.filter(p=>p!==tee)].map(p=>({raw:p.raw.map((x,i)=>x-tee.raw[i]),map:p.map}));
}
function fitRelativeCalibration(pairs){return fitShotCalibration(relativeCalibrationPairs(pairs));}
function validReusableCalibration(f){
 return !!f&&f.version===1&&f.samples===2&&[f.a,f.b,f.tx,f.ty,f.error].every(Number.isFinite)&&
    [1,-1].includes(f.flip)&&Math.hypot(f.a,f.b)>0&&Math.hypot(f.a,f.b)<=1e5&&
    f.tx>=0&&f.tx<=351&&f.ty>=0&&f.ty<=541&&f.error>=0&&f.error<=12;
}
function verifyRelativeCalibration(first,pairs){
 if(!first?.ok)return null;
 const relative=relativeCalibrationPairs(pairs),second=fitShotCalibration(relative);
 if(!second.ok||second.flip!==first.flip)return null;
 const error=Math.max(first.error,second.error,...relative.map(p=>{
  const [x,y]=projectShotCalibration(p.raw,first);return Math.hypot(x-p.map[0],y-p.map[1]);
 }));
 const result={version:1,samples:2,a:first.a,b:first.b,flip:first.flip,tx:first.tx,ty:first.ty,error};
 return validReusableCalibration(result)?result:null;
}
function projectReusableCalibration(raw,f){
 if(!validReusableCalibration(f))return [];
 const tee=raw.find(p=>p.index===0);
 if(!tee)return [];
 return raw.map(p=>{const [x,y]=projectShotCalibration(p.position.map((v,i)=>v-tee.position[i]),f);return {...p,x,y};}).filter(p=>p.x>=0&&p.x<=351&&p.y>=0&&p.y<=541);
}
// Public Golfzon Nasmo code mapping. Always use registered video metadata only.
function flightSampleSummary(data){
 const clubs=['DRIVER','WOOD','UTILITY','IRON','WEDGE'];
 const rows=(data.rows||[]).filter(r=>r.status==='ok');
 const groups=[...clubs,'ALL'].map(club=>{
  const a=rows.filter(r=>club==='ALL'?clubs.includes(r.club):r.club===club);
  const counts=[1,2,3].map(code=>({code,count:a.filter(r=>r.flight===code).length}));
  const known=counts.reduce((n,x)=>n+x.count,0);
  return {club,total:a.length,known,unknown:a.length-known,categories:counts.map(x=>({...x,rate:known?100*x.count/known:null}))};
 });
 return {groups,listed:data.listed,requested:data.requested,received:rows.length,failed:Math.max(0,data.requested-rows.length),unknownClub:rows.filter(r=>!clubs.includes(r.club)&&r.club!=='PUTTER').length,putters:rows.filter(r=>r.club==='PUTTER').length};
}
function clubSampleSummary(data){
 const G=root.Golf,clubs=['DRIVER','WOOD','UTILITY','IRON','WEDGE','PUTTER'],rows=data.rows.filter(r=>r.status==='ok');
 const groups=[...clubs,null].map(club=>{
  const a=rows.filter(r=>(clubs.includes(r.club)?r.club:null)===club);
  const d=a.map(r=>r.carry).filter(v=>Number.isFinite(v)&&v>0);
  return {club,count:a.length,n:d.length,mean:G.mean(d),min:d.length?Math.min(...d):null,max:d.length?Math.max(...d):null,sd:G.sd(d)};
 });
 return {listed:data.listed,requested:data.requested,received:rows.length,failed:data.requested-rows.length,known:rows.filter(r=>clubs.includes(r.club)).length,carryN:groups.reduce((n,g)=>n+g.n,0),groups,flight:flightSampleSummary(data)};
}
function landingSummary(data){
 const keys=['fairway','green','apron','rough','bunker','ob','penalty','drop','unknown'];
 const classify=g=>typeof g==='string'&&/컨시드|더블파/.test(g)?'unknown':teeGround(g);
 const rows=data.rows.filter(r=>r.status==='ok'),events=rows.flatMap(r=>r.shots.map((s,i)=>({category:classify(s.ground),phase:i===0?'first':'later'})));
 const groups=['all','first','later'].map(phase=>{
  const a=events.filter(e=>phase==='all'||phase===e.phase);
  const n=a.filter(e=>e.category!=='unknown'&&e.category!=='drop').length;
  return {phase,total:a.length,n,categories:keys.map(key=>{const count=a.filter(e=>e.category===key).length;return {key,count,rate:key==='unknown'||key==='drop'?null:root.Golf.pct(count,n)};})};
 });
 return {expected:data.expected,received:rows.length,groups};
}

/* Distance similarity only. Carry and total movement are distinct quantities.
 * Suppress ambiguous, incomplete, and penalty/drop observations; never assign
 * a verified shot or use this for club accuracy statistics. */
function holeVideoCandidates(shots,clips){
 const eligible=(shots||[]).map((s,i)=>({index:i+1,d:s.distance,g:teeGround(s.ground)})).filter(s=>Number.isFinite(s.d)&&s.d>=2&&['fairway','rough','bunker','apron','green'].includes(s.g));
 const rows=clips.rows.map(r=>{
  const matches=r.status==='ok'&&Number.isFinite(r.carry)&&r.carry>=2?eligible.filter(s=>Math.abs(s.d-r.carry)<=Math.max(3,r.carry*.06)).map(s=>s.index):[];
  return {...r,matches};
 });
 const counts=new Map();for(const r of rows)for(const i of r.matches)counts.set(i,(counts.get(i)||0)+1);
 const complete=clips.listed===clips.requested&&rows.every(r=>r.status==='ok'&&Number.isFinite(r.carry)&&r.carry>=2);
 return rows.map(({matches,...r})=>({...r,candidate:complete&&matches.length===1&&counts.get(matches[0])===1?matches[0]:null}));
}
// R24: observed landing references, not a terrain-derived optimal target.
function holeStrategy(shots,par,players,no){
 const a=Array.isArray(shots)?shots:[];
 const ordered=a.length>0&&a.every((x,i)=>x.ordinal===i+1);
 const usable=x=>x&&Number.isFinite(x.distance)&&x.distance>=2&&!/컨시드|더블파/.test(x.ground||'');
 const point=(x,i)=>({index:i+1,distance:x.distance,remain:Number.isFinite(x.remain)&&x.remain>=0?x.remain:null});
 const fairway=ordered&&par>=4&&usable(a[0])&&teeGround(a[0].ground)==='fairway'?point(a[0],0):null;
 const validBefore=x=>x&&['fairway','rough','bunker','apron'].includes(teeGround(x.ground))&&!/컨시드|더블파/.test(x.ground||'');
 const greenIndex=ordered?a.findIndex((x,i)=>usable(x)&&String(x.ground).trim()==='그린'&&(i===0||validBefore(a[i-1]))):-1;
 const green=greenIndex>=0?point(a[greenIndex],greenIndex):null;
 const layup=ordered&&par===5&&usable(a[1])&&teeGround(a[1].ground)==='fairway'?point(a[1],1):null;
 const putts=(players||[]).map(p=>p.holes?.find(h=>h.no===no)?.putts).filter(x=>Number.isInteger(x)&&x>=0);
 return {ordered,fairway,green,layup,putting:{n:putts.length,mean:root.Golf.mean(putts),three:root.Golf.pct(putts.filter(x=>x>=3).length,putts.length)}};
}
// The course's R-format integer coordinate component matched observed shot/remaining distances.
// Only extrapolate within a bounded range along a verified prior fairway-shot direction.
function driverRoute(shots,geometry,strategy,average,par){
 if(par<4||!strategy?.fairway||!geometry||!Number.isFinite(average)||average<=0||average>400)return null;
 const raw=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)?p.map(Math.trunc):null;
 const dist=(a,b)=>a&&b?Math.hypot(a[0]-b[0],a[1]-b[1]):NaN;
 const close=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=Math.max(2,b*.03);
 const first=shots[0],tee=raw(first.teePosition),land=raw(first.position),cup=raw(first.mapFrame?.cup);
 const measured=dist(tee,land);
 if(!close(measured,first.distance)||!close(dist(land,cup),first.remain)||measured<20)return null;
 const ratio=average/measured;
 if(ratio<.5||ratio>1.2)return null;
 const t=geometry.points.find(p=>p.index===0),l=geometry.points.find(p=>p.index===1);
 if(!t||!l)return null;
 const landing={x:t.x+(l.x-t.x)*ratio,y:t.y+(l.y-t.y)*ratio};
 if(landing.x<0||landing.x>351||landing.y<0||landing.y>541)return null;
 const world=[tee[0]+(land[0]-tee[0])*ratio,tee[1]+(land[1]-tee[1])*ratio];
 const candidate=par===5?strategy.layup:strategy.green;
 let target=null;
 if(candidate&&candidate.index>1){const shot=shots[candidate.index-1],w=raw(shot.position),p=geometry.points.find(p=>p.index===candidate.index);
  if(p&&close(dist(w,cup),shot.remain)){target={x:p.x,y:p.y,index:candidate.index,distance:dist(world,w),type:par===5?'fairway':'green'};}
 }
 return {landing,remaining:dist(world,cup),target};
}
function carryCandidates(summary,target){
 if(!Number.isFinite(target)||target<=0||target>400)return [];
 return (summary?.groups||[]).filter(g=>['DRIVER','WOOD','UTILITY','IRON','WEDGE'].includes(g.club)&&g.n>=3&&Number.isFinite(g.mean)&&Number.isFinite(g.min)&&Number.isFinite(g.max)&&target>=g.min&&target<=g.max)
 .map(g=>({...g,gap:Math.abs(g.mean-target)})).sort((a,b)=>a.gap-b.gap||b.n-a.n);
}
// R25: plan a chain along verified map anchors. Interpolation is a distance
// scenario, not a terrain-certified safe location or a predicted ball flight.
function automaticHolePlan(shots,g,par,profile,cardAverage){
 if(!g||!Array.isArray(shots)||!shots.length)return null;
 const raw=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)?p.map(Math.trunc):null;
 const d=(a,b)=>a&&b?Math.hypot(a[0]-b[0],a[1]-b[1]):NaN;
 const close=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=Math.max(2,b*.03);
 const first=shots[0],tw=raw(first.teePosition),cw=raw(first.mapFrame?.cup),tp=g.points.find(p=>p.index===0);
 if(!tw||!cw||!tp||!g.cup||d(tw,cw)<10)return null;
 const candidates=shots.map((s,i)=>{const world=raw(s.position),p=g.points.find(x=>x.index===i+1),remaining=d(world,cw);
 return p&&world&&close(remaining,s.remain)?{world,x:p.x,y:p.y,remaining,index:i+1,kind:teeGround(s.ground),ground:String(s.ground||''),distance:s.distance}:null;});
 const firstMovement=close(d(tw,raw(first.position)),first.distance)&&first.distance>=20;
 if(!firstMovement&&!candidates.some(x=>x&&x.remaining>=20))return null;
 const start={world:tw,x:tp.x,y:tp.y,remaining:d(tw,cw),kind:'tee'};
 const pin={world:cw,x:g.cup.x,y:g.cup.y,remaining:0,kind:'pin'};
 // Do not use putt endpoints as green-entry targets.
 const green=candidates.find((x,i)=>x&&x.ground.trim()==='그린'&&x.distance>=2&&(i===0||teeGround(shots[i-1]?.ground)!=='green'));
 const end=green?{...green,kind:'green'}:pin;
 const guide=[start];
 for(const a of candidates){if(!a||a.kind!=='fairway'||/컨시드|더블파/.test(a.ground)||a.index>=(green?.index??Infinity))continue;
  if(a.remaining<guide[guide.length-1].remaining-5&&a.remaining>end.remaining+5&&d(guide[guide.length-1].world,a.world)>10)guide.push(a);
 }
 guide.push(end);
 const groups=(profile?.groups||[]).filter(x=>['DRIVER','WOOD','UTILITY','IRON','WEDGE'].includes(x.club)&&x.n>=1&&Number.isFinite(x.mean)&&x.mean>0&&x.mean<=400);
 const driver=groups.find(x=>x.club==='DRIVER'),nonDriver=groups.filter(x=>x.club!=='DRIVER').sort((a,b)=>b.mean-a.mean);
 const avg=driver?.mean??(Number.isFinite(cardAverage)&&cardAverage>0&&cardAverage<=400?cardAverage:null);
 const previous=shots.map((s,i)=>({s,i})).filter(({s,i})=>(par===3||i>0)&&Number.isFinite(s.distance)&&s.distance>=10&&s.distance<=350&&['fairway','green','rough','bunker','apron'].includes(teeGround(s.ground))&&!(i>0&&teeGround(shots[i-1]?.ground)==='green')&&!/홀인|컨시드|더블파/.test(s.ground)).map(x=>x.s.distance).sort((a,b)=>b-a);
 const previousBudget=previous[0]??null;
 const near=(length,allowDriver=false)=>(allowDriver?groups:nonDriver).filter(x=>length>=x.min&&length<=x.max||Math.abs(x.mean-length)<=Math.max(8,x.mean*.08)).sort((a,b)=>Math.abs(a.mean-length)-Math.abs(b.mean-length)||b.n-a.n)[0]??null;
 const interp=(a,b,t)=>{const world=[a.world[0]+(b.world[0]-a.world[0])*t,a.world[1]+(b.world[1]-a.world[1])*t];return {world,x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,remaining:d(world,cw),kind:'estimated'};};
 // Intersect the distance circle with the successive observed-course guide
 // segments; every interpolated map position stays between two validated anchors.
 function advance(from,seg,budget){
  let a=from;
  for(let i=seg;i<guide.length;i++){
   const b=guide[i],len=d(from.world,b.world);
   if(i===guide.length-1&&len<=budget+1)return {target:b,next:i+1};
   if(len>=budget&&budget>0){
    const vx=b.world[0]-a.world[0],vy=b.world[1]-a.world[1],ux=a.world[0]-from.world[0],uy=a.world[1]-from.world[1],A=vx*vx+vy*vy,B=2*(ux*vx+uy*vy),C=ux*ux+uy*uy-budget*budget;
    if(A>0){const t=(-B+Math.sqrt(Math.max(0,B*B-4*A*C)))/(2*A);if(t>=-1e-8&&t<=1+1e-8){if(t>=.999999)return {target:b,next:i+1};return {target:interp(a,b,Math.max(0,t)),next:i};}}
   }
   a=b;
  }
  return {target:end,next:guide.length};
 }
 const steps=[];let from=start,seg=1;
 for(let i=0;i<6&&seg<guide.length;i++){
  const left=d(from.world,end.world);if(left<1)break;
  let budget,source,club=null;
  if(i===0&&par>=4&&avg!==null){budget=avg;source=driver?'드라이버 평균 캐리':'카드 평균 비거리';club=driver||null;}
  else {
   const direct=near(left,par===3&&i===0);
   if(direct){budget=left;club=direct;source='관측 캐리 근접';}
   else if(nonDriver.length&&nonDriver[0].mean<left){budget=nonDriver[0].mean;club=nonDriver[0];source='관측 평균 캐리';}
   else if(previousBudget&&previousBudget<left-Math.max(5,left*.05)){budget=previousBudget;source='이전 실제 샷 거리';}
   else {budget=left;source='잔여 직선거리';club=near(left,par===3&&i===0);}
  }
  // On doglegs, a reachable later waypoint may be preferable to a direct pin.
  // No extrapolation beyond the last verified target is allowed.
  const r=advance(from,seg,budget),target=r.target,length=d(from.world,target.world);
  if(length<1)break;
  if(Math.abs(length-budget)>Math.max(8,budget*.08)){club=near(length,par===3&&i===0);source='목표까지 직선거리';}
  if(!club&&!(i===0&&par>=4&&source==='카드 평균 비거리'))club=near(length,par===3&&i===0);
  const reached=r.next>=guide.length;
  steps.push({no:i+1,from,to:target,distance:length,remaining:target.remaining,club:club?.club??null,sample:club?.n??0,clubMean:club?.mean??null,source,reached});
  from=target;seg=r.next;
 }
 return {steps,guide,green:!!green,pin,complete:steps.length>0&&steps[steps.length-1].reached,driverAverage:avg,driverSample:driver?.n??0,driverSource:driver?'나스모 드라이버 캐리':avg===null?'미확인':'스코어카드 평균 비거리 (클럽 미확인)',fairwayAnchors:guide.filter(x=>x.kind==='fairway').length,puttReference:green?d(green.world,cw):null};
}
// R26: conservative raster-derived target candidates. The course image is not
// a terrain GIS: unknown pixels are excluded; no roll, slope or flight model.
function terrainRaster(rgba,w,h,g,scale,shots){
 if(!rgba||rgba.length!==w*h*4||w<100||h<150||!g?.cup||!(scale>0))return null;
 const n=w*h,dx=351/w,dy=541/h,pin=g.cup;
 const center=i=>({x:(i%w+.5)*dx,y:(Math.floor(i/w)+.5)*dy});
 const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)*scale;
 const rgb=i=>[rgba[i*4],rgba[i*4+1],rgba[i*4+2]];
 const grass=i=>{const [r,g,b]=rgb(i);return rgba[i*4+3]>240&&r>=75&&g>=140&&g-r>=27&&g-b>=40&&r-b>=-12&&r-b<=38&&g<=235;};
 const rejects=g.points.filter(p=>p.index>0&&['rough','bunker','penalty','drop','ob','apron'].includes(teeGround(shots[p.index-1]?.ground)));
 // Build green component only around the known cup, using its local green palette.
 let seed=-1,best=Infinity;
 for(let i=0;i<n;i++){if(!grass(i))continue;const [r,g,b]=rgb(i),dd=distance(center(i),pin);if(dd<best&&dd<=8&&r>=90&&g>=165){seed=i;best=dd;}}
 const green=new Uint8Array(n),fair=new Uint8Array(n);
 if(seed>=0){
  const c=rgb(seed),q=[seed];green[seed]=1;
  for(let k=0;k<q.length;k++){const i=q[k],x=i%w,y=Math.floor(i/w);
   for(const j of [x>0?i-1:-1,x<w-1?i+1:-1,y>0?i-w:-1,y<h-1?i+w:-1]){
    if(j<0||green[j]||!grass(j)||distance(center(j),pin)>36)continue;
    const a=rgb(j);if(Math.max(...a.map((v,t)=>Math.abs(v-c[t])))>32)continue;
    green[j]=1;q.push(j);
   }
  }
 }
 for(let i=0;i<n;i++){
  if(!grass(i))continue;
  const p=center(i);
  if(rejects.some(q=>distance(p,q)<6)){green[i]=0;continue;}
  if(!green[i]&&distance(p,pin)>30)fair[i]=1;
 }
 // Distance to nearest excluded pixel (chamfer transform); edge buffer in metres.
 function clearance(mask){
  const f=new Float32Array(n),step=Math.min(dx,dy)*scale;
  for(let i=0;i<n;i++)f[i]=mask[i]&&i%w>0&&i%w<w-1&&i>=w&&i<n-w?1e6:0;
  for(let i=0;i<n;i++){if(!f[i])continue;f[i]=Math.min(f[i],f[i-1]+1,f[i-w]+1,f[i-w-1]+Math.SQRT2,f[i-w+1]+Math.SQRT2);}
  for(let i=n-1;i>=0;i--){if(!f[i])continue;f[i]=Math.min(f[i],f[i+1]+1,f[i+w]+1,f[i+w-1]+Math.SQRT2,f[i+w+1]+Math.SQRT2);}
  return f.map(v=>v*step);
 }
 const fc=clearance(fair),gc=clearance(green),candidates=[];
 for(let y=1;y<h-1;y+=2)for(let x=1;x<w-1;x+=2){const i=y*w+x,kind=green[i]?'green':fair[i]?'fairway':null;if(!kind)continue;
  const margin=kind==='green'?gc[i]:fc[i];if(margin<(kind==='green'?3.5:5))continue;
  const p=center(i);candidates.push({...p,kind,margin,remaining:distance(p,pin)});
 }
 return {candidates,scale,greenCount:candidates.filter(p=>p.kind==='green').length,fairwayCount:candidates.filter(p=>p.kind==='fairway').length};
}
// R27: pre-analysed candidate grids for the exact verified course/map/pin.
// Data contain only candidate coordinates and estimated clearance, not source image pixels.
function referenceTerrain(shots,g,scale,reference=root.TED_TERRAIN_REFERENCE){
 if(!reference||!g||!g.cup||!(scale>0)||shots?.[0]?.mapFrame?.courseId!=='100001080')return null;
 const r=reference[g.image],frame=shots[0].mapFrame;
 if(!r||r.hole!==frame.hole||r.encoding!=='xykm-v1'||Math.abs(scale/r.scale-1)>.05||Math.hypot(g.cup.x-r.pin[0],g.cup.y-r.pin[1])>3)return null;
 let data;try{data=atob(r.data);}catch(e){return null;}
 if(data.length%4||data.length>60000)return null;
 const hazards=g.points.filter(p=>p.index>0&&['rough','bunker','penalty','drop','ob','apron'].includes(teeGround(shots[p.index-1]?.ground)));
 const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)*scale,candidates=[];
 for(let i=0;i<data.length;i+=4){
  const x=data.charCodeAt(i),y=data.charCodeAt(i+1)+((data.charCodeAt(i+2)&1)<<8),kind=(data.charCodeAt(i+2)&2)?'green':'fairway';
  if(x>=232||y>=357)continue;
  const p={x:(x+.5)*351/232,y:(y+.5)*541/357,kind};
  let margin=data.charCodeAt(i+3)*.5*scale;
  for(const bad of hazards)margin=Math.min(margin,distance(p,bad)-6);
  if(margin<(kind==='green'?3.5:5))continue;
  candidates.push({...p,margin,remaining:distance(p,g.cup)});
 }
 return {candidates,scale,source:'reference',greenCount:candidates.filter(p=>p.kind==='green').length,fairwayCount:candidates.filter(p=>p.kind==='fairway').length};
}
function terrainScale(shots,g){
 if(!g||!shots?.length||!g.cup)return null;
 const p=g.points.find(p=>p.index===0),s=shots[0],t=s.teePosition,c=s.mapFrame?.cup;
 if(!p||!t||!c)return null;
 const world=(a,b)=>Math.hypot(Math.trunc(a[0])-Math.trunc(b[0]),Math.trunc(a[1])-Math.trunc(b[1]));
 const pixels=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
 const scale=world(t,c)/pixels(p,g.cup);if(!Number.isFinite(scale)||scale<.1||scale>3)return null;
 let verified=0;
 for(const a of g.points.filter(p=>p.index>0)){
  const z=shots[a.index-1];
  for(const [actual,measured] of [[z.remain,pixels(a,g.cup)*scale],...(a.index===1?[[z.distance,pixels(a,p)*scale]]:[])]){
   if(!Number.isFinite(actual)||actual<20)continue;
   if(Math.abs(actual-measured)>Math.max(8,actual*.08))return null;verified++;
  }
 }
 return verified?scale:null;
}
function terrainHolePlan(shots,g,par,profile,cardAverage,terrain){
 const scale=terrainScale(shots,g);if(!terrain||!scale||Math.abs(terrain.scale-scale)>.01)return null;
 const pin=g.cup,dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)*scale;
 const tee=g.points.find(p=>p.index===0),groups=(profile?.groups||[]).filter(x=>['DRIVER','WOOD','UTILITY','IRON','WEDGE'].includes(x.club)&&x.n>=1&&Number.isFinite(x.mean)&&x.mean>0&&x.mean<=400);
 const driver=groups.find(x=>x.club==='DRIVER'),non=groups.filter(x=>x.club!=='DRIVER'),avg=driver?.mean??(Number.isFinite(cardAverage)&&cardAverage>0&&cardAverage<=400?cardAverage:null);
 const prior=shots.filter((s,i)=>(par===3||i>0)&&s.distance>=10&&s.distance<=350&&['fairway','green','rough','bunker','apron'].includes(teeGround(s.ground))&&!(i>0&&teeGround(shots[i-1]?.ground)==='green')).map(s=>s.distance);
 const prev=prior.length?Math.max(...prior):null,nonMax=non.length?Math.max(...non.map(x=>x.mean)):null;
 const near=(length,clubs)=>clubs.filter(x=>length>=x.min&&length<=x.max||Math.abs(x.mean-length)<=Math.max(8,x.mean*.12)).sort((a,b)=>Math.abs(a.mean-length)-Math.abs(b.mean-length)||b.n-a.n)[0]||null;
 const steps=[];let from={...tee,kind:'tee',remaining:dist(tee,pin)},reason='';
 for(let i=0;i<6;i++){
  const drive=i===0&&par>=4,clubs=drive?(driver?[driver]:[]):non,budget=drive?avg:(nonMax??prev);
  if(!(budget>0)){reason='해당 샷 거리 표본 부족';break;}
  const choices=terrain.candidates.map(p=>({...p,length:dist(from,p)})).filter(p=>p.length>=3&&p.length<=budget*1.05&&p.remaining<from.remaining-Math.min(8,p.length*.2));
  // Prefer reachable green interior; fairway choices balance reachable distance,
  // forward progress and clearance. Do not force a full-distance unsafe shot.
  const greens=drive?[]:choices.filter(p=>p.kind==='green');
  const fair=choices.filter(p=>p.kind==='fairway'&&p.length>=Math.min(budget*.49,from.remaining*.6));
  const targets=greens.length?greens:fair;
  if(!targets.length){reason='거리 범위 내 확인 가능한 착지 후보 없음';break;}
  const score=p=>p.kind==='green'?Math.min(p.margin,12)*2-p.remaining*.45:Math.min(p.margin,18)*3.0+(from.remaining-p.remaining)*.20-Math.abs(p.length-budget)*.42;
  const target=targets.reduce((a,b)=>score(a)>=score(b)?a:b);
  let club=near(target.length,clubs);
  const source=drive?(driver?'드라이버 평균 캐리':'카드 평균 비거리'):(club?'관측 클럽 캐리':nonMax?'클럽 캐리 범위 참고':'이전 샷 거리 참고');
  if(drive&&driver&&Math.abs(target.length-driver.mean)<=Math.max(8,driver.mean*.1))club=driver;
  if(drive&&target.length<budget*.87){const alt=near(target.length,non);if(alt)club=alt;}
  steps.push({no:i+1,from,to:target,distance:target.length,remaining:target.remaining,club:club?.club??null,sample:club?.n??0,clubMean:club?.mean??null,source,reached:target.kind==='green'});
  from=target;if(target.kind==='green')break;
 }
 const complete=steps.at(-1)?.reached===true;
 return {steps,scale,green:complete,complete,puttReference:complete?steps.at(-1).remaining:null,reason:complete?'':reason||'추가 샷 필요',driverAverage:avg};
}

root.Extras={flightSampleSummary,referenceTerrain,terrainRaster,terrainScale,terrainHolePlan,automaticHolePlan,holeStrategy,driverRoute,carryCandidates,decodeYardagePixel,recordedShotGeometry,shotCalibrationKey,fitRelativeCalibration,verifyRelativeCalibration,validReusableCalibration,projectReusableCalibration,calibrationCapture,rawShotPoints,fitShotCalibration,projectShotCalibration,holeVideoCandidates,clubSampleSummary,landingSummary,shotMapGeometry,personalReport,puttingSummary,puttingShots,approachAnalysis,teeGround,teeAnalysis,challenges,similar,cardRating,individualRankings,seasonTrend,holeRanking,signatureHoles,simulateRank,makeSnapshot,validSnapshot,appendSnapshot,snapshotChanges,playerTimeline};if(typeof module!=='undefined')module.exports=root.Extras;
})(typeof globalThis==='undefined'?this:globalThis);

