'use strict';
const a=require('node:assert/strict'),fs=require('node:fs'),Golf=require('./metrics.js'),X=require('./extras.js');
const {participationCounts}=new Function('Golf',fs.readFileSync(__dirname+'/api.js','utf8')+';return {participationCounts}')(Golf);
const all=[{userNo:1,roundCount:3},{userNo:2,roundCount:'2'},{userNo:3,roundCount:1},{userNo:4,roundCount:1}];
const summary={joinCount:4,roundCount:7,ccInfo:[{}]};
let n=0;const eq=(x,y)=>{a.deepEqual(x,y);n++};
let r=participationCounts(all,summary);
eq(r.counts,[3,2,1,1]);eq(r.complete,true);eq(r.valid,4);eq(r.source,'stroke');eq(r.total,7);eq(r.joinCount,4);
for(const changed of [null,undefined,0,-1,2.5,'NaN',true,' 2 ','2.0']){
 r=participationCounts(all.map((p,i)=>i===1?{...p,roundCount:changed}:p),summary);
 eq(r.complete,false);eq(r.counts,[null,null,null,null]);
}
for(const bad of [{...summary,joinCount:5},{...summary,roundCount:8},{...summary,roundCount:6},{...summary,roundCount:null},{...summary,ccInfo:[{},{}]}]){
 r=participationCounts(all,bad);eq(r.complete,false);eq(r.counts,[null,null,null,null]);
}
eq(participationCounts([all[0],all[0],all[2],all[3]],summary).complete,false);
eq(participationCounts(all.slice(1),summary).complete,false);
const base={scope:'test',at:1000,rows:[{name:'A',rank:1,score:0,titles:[]}]};
const before={...base,rows:[{...base.rows[0],roundCount:2}]};
const after={...before,at:2000,rows:[{...before.rows[0],roundCount:4}]};
eq(X.validSnapshot(base),true);eq(X.validSnapshot(before),true);eq(X.validSnapshot({...base,rows:[{...base.rows[0],roundCount:0}]}),false);
eq(X.appendSnapshot([before],after).length,2);eq(X.appendSnapshot([after],{...after,at:3000}).length,1);
eq(X.appendSnapshot([after],{...after,at:3000,participationVerified:true}).length,2);
eq(X.snapshotChanges(before,after).changes[0].roundDelta,2);
eq(X.snapshotChanges(base,after).changes.length,0);
eq(X.snapshotChanges(before,{...base,at:2000}).changes.length,0);
eq(X.snapshotChanges(after,{...before,at:3000}).changes[0].roundDelta,-2);
console.log(n+' participation assertions passed');
