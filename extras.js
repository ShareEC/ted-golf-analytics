(function(root){'use strict';
function pair(a,b){const rows=a.holes.map((h,i)=>({no:h.no,score:Math.min(h.score,b.holes[i].score),owner:h.score===b.holes[i].score?'both':h.score<b.holes[i].score?'self':'other'}));const total=rows.reduce((s,h)=>s+h.score,0);return {rows,total,gain:a.total-total,gainBoth:Math.min(a.total,b.total)-total,help:rows.filter(h=>h.owner==='other').length,self:rows.filter(h=>h.owner==='self').length,tie:rows.filter(h=>h.owner==='both').length};}
function partners(p,ms){return ms.filter(m=>m.player!==p.player).map(m=>({player:m.player,...pair(p,m)})).sort((a,b)=>a.total-b.total||b.gainBoth-a.gainBoth||a.player.localeCompare(b.player));}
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
root.Extras={pair,partners,challenges,similar};if(typeof module!=='undefined')module.exports=root.Extras;
})(typeof globalThis==='undefined'?this:globalThis);
