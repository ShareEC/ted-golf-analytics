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
function similar(p,ms){const axes=root.Golf.axes;const valid=axes.map(([key,,up])=>({key,up,values:ms.map(m=>m[key])}));const pv=valid.map(x=>root.Golf.percentile(p[x.key],x.values,x.up));return ms.filter(m=>m.player!==p.player).map(m=>{const mv=valid.map(x=>root.Golf.percentile(m[x.key],x.values,x.up)), dif=pv.flatMap((v,i)=>v!==null&&mv[i]!==null?[(v-mv[i])**2]:[]);return {player:m.player,n:dif.length,score:dif.length===6?100-Math.sqrt(dif.reduce((a,b)=>a+b,0)/dif.length):null};}).filter(x=>x.score!==null).sort((a,b)=>b.score-a.score||a.player.localeCompare(b.player));}

function cardRating(p,players){
 const G=root.Golf;
 const defs=[['avgDistance','비거리',true],['fir','페어웨이 적중',true],['gir','그린 적중',true],['parSave','파 이하 비율',true],['three','3퍼트 억제',false],['double','더블보기 억제',false]];
 const dimensions=defs.map(([key,label,up])=>{const values=players.map(m=>m[key]).filter(v=>Number.isFinite(v)&&(key!=='avgDistance'||v>0)),value=key==='avgDistance'&&!(p[key]>0)?null:p[key];return {key,label,n:values.length,score:G.percentile(value,values,up)}});
 const valid=dimensions.filter(d=>d.score!==null).length;
 return {dimensions,valid,overall:valid===dimensions.length?G.mean(dimensions.map(d=>d.score)):null};
}

/* All ranks below are calculated sample ranks, not official tournament ranks. */
function individualRankings(players,awards){
 const rows=players.map(p=>{const rating=cardRating(p,players),titles=root.Fun.playerAwards(p.player,awards),medals=[1,2,3].map(rank=>titles.filter(t=>t.rank===rank).length),ch=challenges(p),eligible=ch.filter(t=>t.done!==null).length,done=ch.filter(t=>t.done===true).length;return {player:p.player,overall:rating.overall===null?null:Math.round(rating.overall*10)/10,medals,titleCount:titles.length,eligible,done,challengeRank:null};});
 const order=(a,b)=>a.player.localeCompare(b.player,'ko',{numeric:true});
 const ranked=(list,compare)=>{const sorted=list.slice().sort((a,b)=>compare(a,b)||order(a,b));return sorted.map((r,i)=>({...r,rank:i===0?1:compare(r,sorted[i-1])===0?1+sorted.filter(x=>compare(x,r)<0).length:i+1}));};
 const ability=ranked(rows.filter(r=>r.overall!==null),(a,b)=>b.overall-a.overall);
 const medalCompare=(a,b)=>b.medals[0]-a.medals[0]||b.medals[1]-a.medals[1]||b.medals[2]-a.medals[2];
 const titles=ranked(rows.filter(r=>r.titleCount>0),medalCompare);
 const challenge=ranked(rows.filter(r=>r.eligible===10),(a,b)=>b.done-a.done);
 return {ability,titles,challenge,rows};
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
root.Extras={challenges,similar,cardRating,individualRankings,holeRanking,signatureHoles,simulateRank};if(typeof module!=='undefined')module.exports=root.Extras;
})(typeof globalThis==='undefined'?this:globalThis);
