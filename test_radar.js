'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const source=fs.readFileSync(__dirname+'/app.js','utf8');
const start=source.indexOf('function radarMarkup('),end=source.indexOf('function player(){',start);
assert(start>=0&&end>start);
const render=new Function('esc','fmt',source.slice(start,end)+';return radarMarkup')(String,(v,d)=>Number.isFinite(v)?v.toFixed(d):'—');
let cases=0;
for(let mask=0;mask<64;mask++){
 const axes=Array.from({length:6},(_,i)=>({name:'axis '+i,v:mask&(1<<i)?[0,89,97,62,94,91][i]:null,n:35}));
 const markup=render(axes),valid=axes.filter(a=>a.v!==null).length,expected=axes.filter((a,i)=>a.v!==null&&axes[(i+1)%6].v!==null).length;
 assert.equal((markup.match(/class="radar-data-polygon"/g)||[]).length,valid===6?1:0);
 assert.equal((markup.match(/class="radar-data-edge"/g)||[]).length,valid===6?0:expected);
 assert.equal((markup.match(/<circle /g)||[]).length,valid);
 assert.equal((markup.match(/>N\/A<\/tspan>/g)||[]).length,6-valid);
 assert.equal((markup.match(/class="radar-missing-axis"/g)||[]).length,6-valid);
 assert.equal((markup.match(/<i style="width:/g)||[]).length,valid);
 assert(!/NaN|Infinity/.test(markup));
 if(mask&1)assert(markup.includes('width:0%'));
 if(!valid)assert(markup.includes('비교 가능한 능력치 데이터 부족'));
 cases++;
}
console.log(cases+' radar missing-value combinations passed');
