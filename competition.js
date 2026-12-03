(function(root){'use strict';
function champions(ms){return [3,4,5].map(par=>{const a=ms.map(m=>({name:m.player,avg:Golf.mean(m.holes.filter(h=>h.par===par).map(h=>h.score))})).filter(x=>x.avg!==null);const best=a.length?Math.min(...a.map(x=>x.avg)):null;return {par,best,n:a.length,names:a.filter(x=>x.avg===best).map(x=>x.name)}})}
function teams(ms){const a=[...ms].sort((x,y)=>x.total-y.total||x.player.localeCompare(y.player)),n=a.length;if(n<4)return null;let reserve=null;if(n%2)reserve=a.pop();const A=[],B=[];a.forEach((m,i)=>(i%4===0||i%4===3?A:B).push(m));const rows=A[0].holes.map((h,i)=>({no:h.no,a:Math.min(...A.map(m=>m.holes[i].score)),b:Math.min(...B.map(m=>m.holes[i].score))}));return {A,B,reserve,rows,ta:rows.reduce((s,h)=>s+h.a,0),tb:rows.reduce((s,h)=>s+h.b,0)}}
function rivals(p,ms){return ms.filter(m=>m.player!==p.player).map(m=>({name:m.player,diff:m.total-p.total})).sort((a,b)=>Math.abs(a.diff)-Math.abs(b.diff)||a.name.localeCompare(b.name))}
root.Competition={champions,teams,rivals};if(typeof module!=='undefined')module.exports=root.Competition;
})(globalThis);
