(function(root){'use strict';
function champions(ms){return [3,4,5].map(par=>{const a=ms.map(m=>({name:m.player,avg:Golf.mean(m.holes.filter(h=>h.par===par).map(h=>h.score))})).filter(x=>x.avg!==null);const best=a.length?Math.min(...a.map(x=>x.avg)):null;return {par,best,n:a.length,names:a.filter(x=>x.avg===best).map(x=>x.name)}})}
function rivals(p,ms){return ms.filter(m=>m.player!==p.player).map(m=>({name:m.player,diff:m.total-p.total})).sort((a,b)=>Math.abs(a.diff)-Math.abs(b.diff)||a.name.localeCompare(b.name))}
root.Competition={champions,rivals};if(typeof module!=='undefined')module.exports=root.Competition;
})(globalThis);
