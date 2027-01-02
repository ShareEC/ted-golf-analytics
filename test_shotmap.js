'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),Golf=require('./metrics.js'),X=require('./extras.js');
const api=fs.readFileSync(__dirname+'/api.js','utf8');
const {shotPosition,courseMapUrl,courseCoordinateCandidates,recordedMapFrame}=new Function('Golf',api+';return {shotPosition,courseMapUrl,courseCoordinateCandidates,recordedMapFrame}')(Golf);
let n=0;const eq=(a,b)=>{assert.deepEqual(a,b);n++},ok=x=>{assert.ok(x);n++};
eq(shotPosition('6000','6001'),[6000,6001]);eq(shotPosition(null,1),null);eq(shotPosition(1,Infinity),null);eq(shotPosition(1e9,0),null);
eq(courseMapUrl('/yardage/entire/map.jpg'),'https://i.gzcdn.net/images/cc/yardage/entire/map.jpg');
for(const p of ['//evil.test/a.jpg','https://evil.test/a.jpg','/../x.jpg','/a.svg','/a.jpg?x=1','/a%2fb.jpg'])eq(courseMapUrl(p),null);
const shots=[{teePosition:[6000,6000],position:[6170,6000],ground:'페어웨이',distance:230},{position:[6260,6000],ground:'그린',distance:120},{ground:'러프',distance:1},{position:[6261,6000],ground:'홀인',distance:1}];
const g=X.shotMapGeometry(1,shots,'black');eq(g.valid,3);eq(g.expected,4);eq(g.points.map(p=>p.index),[0,1,2,4]);eq(g.segments.map(s=>[s.from.index,s.to.index]),[[0,1],[1,2]]);
ok(Math.abs(g.points[0].x-179.3)<1e-8);ok(Math.abs(g.points[0].y-463.5)<1e-8);ok(g.points[1].y<g.points[0].y);
const w=X.shotMapGeometry(1,shots,'white');eq(w.points[0].x,196.2);eq(w.points[0].y,438.5);
const red=X.shotMapGeometry(1,shots,'red');eq(red.points[0].x,221.2);eq(red.points[0].y,375.7);
eq(X.shotMapGeometry(7,shots),null);eq(X.shotMapGeometry(15,shots),null);eq(X.shotMapGeometry(19,shots),null);eq(X.shotMapGeometry(1,[{position:[1,2]}]),null);eq(X.shotMapGeometry(1,shots,'unknown'),null);
const out=X.shotMapGeometry(1,[{teePosition:[6000,6000],position:[9000,9000]}]);eq(out.valid,0);eq(out.segments.length,0);
eq(X.shotMapGeometry(1,[{teePosition:[6000,6000],position:[6000,6000]}]).valid,1);
console.log(n+' shot map assertions passed');


const raw=X.rawShotPoints(shots);eq(raw.map(p=>p.index),[0,1,2,4]);
const make=(raw,map)=>({raw,map});
const pairs=[make([100,100],[100,400]),make([300,100],[100,200]),make([200,170],[170,300])];
const fit=X.fitShotCalibration(pairs);ok(fit.ok);ok(fit.error<1e-8);
const projected=X.projectShotCalibration([250,150],fit);ok(Math.abs(projected[0]-150)<1e-8);ok(Math.abs(projected[1]-250)<1e-8);
const reflected=[make([0,0],[100,400]),make([200,0],[100,200]),make([100,70],[30,300])];
ok(X.fitShotCalibration(reflected).ok);eq(X.fitShotCalibration(reflected).flip,-1);
eq(X.fitShotCalibration(pairs.slice(0,2)).reason,'need3');
eq(X.fitShotCalibration([...pairs.slice(0,2),make([200,100],[100,300])]).reason,'degenerate');
eq(X.fitShotCalibration([...pairs.slice(0,2),make([200,170],[200,300])]).reason,'residual');
eq(X.fitShotCalibration([...pairs.slice(0,2),make([200,170],[500,300])]).reason,'invalid');
console.log(n+' total assertions with manual calibration passed');

const candidates=courseCoordinateCandidates({backTeeX:'123',backTeeY:456,green:{x:789,y:123,name:'PRIVATE'},pin:[1,2],userId:12345,private:{x:1},mapX:Infinity});
eq(candidates,{backTeeX:123,backTeeY:456,'green.x':789,'green.y':123,pin:[1,2]});
const capture=X.calibrationCapture('1354834',{courseId:'100001081',courseOrder:['전주','익산']},[{no:1,par:4,status:'ok',player:'PRIVATE',shots:[{teePosition:[10,20],position:[30,50],ground:'페어웨이',distance:30,userId:123}]}],[{no:1,mapImage:'https://i.gzcdn.net/images/cc/test.jpg',black:400,white:350,coordinateCandidates:candidates}], 'verified');
eq(capture.rows.length,18);eq(capture.coverage,{shotHoles:1,mapHoles:1,teeHoles:1});eq(capture.rows[0].shots[0].teePosition,[10,20]);ok(!JSON.stringify(capture).includes('PRIVATE'));ok(!JSON.stringify(capture).includes('userId'));
eq(capture.rows[1].status,'not-requested');
console.log(n+' total coordinate capture and calibration assertions passed');
const first=[{index:0,raw:[100,100],map:[100,400]},{index:1,raw:[300,100],map:[100,200]},{index:2,raw:[200,170],map:[170,300]}];
const second=[{index:0,raw:[5000,5000],map:[100,400]},{index:1,raw:[5180,5000],map:[100,220]},{index:2,raw:[5100,5080],map:[180,300]}];
const rel=X.fitRelativeCalibration(first);ok(rel.ok);
const stored=X.verifyRelativeCalibration(rel,second);ok(X.validReusableCalibration(stored));ok(stored.error<1e-8);
eq(X.projectReusableCalibration([{index:0,position:[900,900]},{index:1,position:[1100,900]}],stored).map(p=>[p.x,p.y]),[[100,400],[100,200]]);
eq(X.projectReusableCalibration([{index:1,position:[1100,900]}],stored),[]);
eq(X.verifyRelativeCalibration(rel,second.map(p=>({...p,map:[p.map[0]+20,p.map[1]]}))),null);
eq(X.fitRelativeCalibration(first.slice(1)).reason,'need3');
eq(X.validReusableCalibration({...stored,error:13}),false);
eq(X.validReusableCalibration({...stored,samples:1}),false);
const k=X.shotCalibrationKey('100001081',1,'https://i.gzcdn.net/images/cc/test.jpg','black');ok(k);
ok(k!==X.shotCalibrationKey('100001081',1,'https://i.gzcdn.net/images/cc/test.jpg','white'));
eq(X.shotCalibrationKey(null,1,'https://i.gzcdn.net/images/cc/test.jpg','black'),null);
eq(X.shotCalibrationKey('100001081',1,'https://evil.test/test.jpg','black'),null);
console.log(n+' total reusable calibration assertions passed');

// R20 synthetic packed map coordinates following the observed 232x357 format.
const f=recordedMapFrame({ciCode:100001080,holeNo:1,mapLeft:0,mapTop:0,mapRight:232,mapBottom:357,holeX:6000.5110,holeY:6000.5040,yardageImage:'/images/cc/fixture/1.jpg'});
ok(f);eq(f.courseId,'100001080');
eq(X.decodeYardagePixel(6000.5110),110);eq(X.decodeYardagePixel(6000.5300),300);eq(X.decodeYardagePixel(4000.1000),100);eq(X.decodeYardagePixel(6000.5610),110);
const original=[{mapFrame:f,teePosition:[6000.5110,6000.5300],position:[6000.5120,6000.5150],distance:200},{mapFrame:f,teePosition:[6000.5110,6000.5300],position:[6000.5110,6000.5040]}];
const model=X.recordedShotGeometry(original,'100001080',1,f.image);
ok(model);eq(model.valid,2);eq(model.segments.length,2);ok(Math.abs(model.points[0].y-300*541/357)<1e-8);ok(Math.abs(model.cup.x-110*351/232)<1e-8);
eq(X.recordedShotGeometry(original,'100001081',1),null);eq(X.recordedShotGeometry(original,'100001080',2),null);eq(X.recordedShotGeometry(original,'100001080',1,'https://i.gzcdn.net/images/cc/wrong.jpg'),null);eq(X.recordedShotGeometry([original[0],{...original[1],mapFrame:null}],'100001080',1),null);
eq(recordedMapFrame({ciCode:100001080,holeNo:1,mapLeft:1,mapTop:0,mapRight:232,mapBottom:357,holeX:1,holeY:1,yardageImage:'/images/cc/fixture/1.jpg'}),null);
console.log(n+' total recorded shot map assertions passed');

// R24 strategy: observed first fairway and green approach, validated projected distance.
{
 const frame={courseId:'100001080',hole:1,width:232,height:357,image:'https://i.gzcdn.net/images/cc/fixture/1.jpg',cup:[6400.511,6000.504]};
 const base={mapFrame:frame,teePosition:[6000.511,6000.530]};
 const shots=[{...base,ordinal:1,position:[6200.512,6000.515],distance:200,remain:200,ground:'페어웨이'},{...base,ordinal:2,position:[6390.511,6000.505],distance:190,remain:10,ground:'그린'}];
 const g=X.recordedShotGeometry(shots,'100001080',1),q=X.holeStrategy(shots,4,[{holes:[{no:1,putts:2}]},{holes:[{no:1,putts:3}]}],1);
 assert.equal(q.green.index,2);assert.equal(q.putting.three,50);assert.equal(q.fairway.remain,200);
 const route=X.driverRoute(shots,g,q,180,4);assert.equal(route.remaining,220);assert.equal(route.target.distance,210);
 assert.equal(X.driverRoute(shots,g,q,300,4),null);assert.equal(X.driverRoute([{...shots[0],remain:100},shots[1]],g,q,180,4),null);
 assert.equal(X.holeStrategy(shots.map(x=>({...x,ordinal:undefined})),4,[],1).fairway,null);
 const profile=X.clubSampleSummary({listed:6,requested:6,rows:[180,200,220].map(carry=>({status:'ok',club:'WOOD',carry})).concat([200,210].map(carry=>({status:'ok',club:'IRON',carry})),[{status:'ok',club:'PUTTER',carry:210}])});
 assert.deepEqual(X.carryCandidates(profile,210).map(x=>x.club),['WOOD']);assert.deepEqual(X.carryCandidates(profile,250),[]);
 console.log('R24 course strategy assertions passed');
}

// R25: auto plan for both an observed fairway route and a missing fairway anchor;
// 3+ shots use a continuous chain and map interpolation, not manual carry input.
{
 const frame={courseId:'100001080',hole:1,width:232,height:357,image:'https://i.gzcdn.net/images/cc/fixture/1.jpg',cup:[6520.511,6000.504]};
 const base={mapFrame:frame,teePosition:[6000.511,6000.530]};
 const shots=[{...base,ordinal:1,position:[6200.512,6000.520],distance:200,remain:320,ground:'페어웨이'},{...base,ordinal:2,position:[6400.512,6000.510],distance:200,remain:120,ground:'페어웨이'},{...base,ordinal:3,position:[6510.511,6000.505],distance:110,remain:10,ground:'그린'}];
 const g=X.recordedShotGeometry(shots,'100001080',1);
 const profile=X.clubSampleSummary({listed:4,requested:4,rows:[{status:'ok',club:'DRIVER',carry:180},{status:'ok',club:'WOOD',carry:200},{status:'ok',club:'IRON',carry:130},{status:'ok',club:'PUTTER',carry:3}]});
 const q=X.automaticHolePlan(shots,g,5,profile,250);assert.equal(q.steps.length,3);assert.equal(q.complete,true);assert.equal(q.driverSample,1);assert.equal(Math.round(q.steps[0].distance),180);assert.equal(q.steps[0].club,'DRIVER');assert.equal(Math.round(q.steps[1].distance),200);assert.equal(Math.round(q.steps[2].distance),130);assert.equal(q.steps[2].club,'IRON');assert.deepEqual(q.steps[1].from,q.steps[0].to);assert.deepEqual(q.steps[2].from,q.steps[1].to);assert.equal(q.puttReference,10);
 const poor=shots.map(s=>({...s,ground:s.ground==='페어웨이'?'러프':s.ground}));const p=X.automaticHolePlan(poor,X.recordedShotGeometry(poor,'100001080',1),5,null,220);assert.equal(p.fairwayAnchors,0);assert.equal(p.steps.length>=2,true);assert.equal(Math.round(p.steps[0].distance),220);assert.equal(p.steps[0].club,null);
 const test3=[{...base,mapFrame:{...frame,cup:[6180.511,6000.504]},position:[6179.511,6000.505],distance:178.5,remain:1,ordinal:1,ground:'그린'}];const r=X.automaticHolePlan(test3,X.recordedShotGeometry(test3,'100001080',1),3,null,220);assert.equal(r.complete,true);assert.equal(r.steps.length,1);
 assert.equal(X.automaticHolePlan(shots,null,5,profile,250),null);
 console.log('R25 automatic course plan assertions passed');
}

// R26 — hazard-aware raster candidates with a bunker exactly on the nominal drive.
{
 const w=351,h=541,buf=new Uint8Array(w*h*4),fill=(x1,y1,x2,y2,c)=>{for(let y=y1;y<y2;y++)for(let x=x1;x<x2;x++)buf.set([...c,255],(y*w+x)*4);};
 fill(0,0,w,h,[40,90,34]);fill(125,80,225,450,[106,170,96]);fill(140,32,210,81,[118,189,107]);
 fill(155,245,195,285,[215,201,181]);fill(125,320,140,350,[80,145,185]);
 const shots=[{teePosition:[6000,6000],position:[6200,6000],mapFrame:{cup:[6400,6000]},distance:200,remain:200,ground:'벙커'},
 {position:[6400,6000],distance:200,remain:0,ground:'그린'}];
 const g={cup:{x:175,y:60},points:[{index:0,x:175,y:460},{index:1,x:175,y:260},{index:2,x:175,y:60}]};
 const scale=X.terrainScale(shots,g);assert.equal(scale,1);
 const mask=X.terrainRaster(buf,w,h,g,scale,shots);
 assert(mask.fairwayCount>0&&mask.greenCount>0);
 const plan=X.terrainHolePlan(shots,g,4,{groups:[{club:'DRIVER',n:4,mean:200,min:190,max:210},{club:'WOOD',n:4,mean:200,min:190,max:210}]},200,mask);
 assert(plan.steps.length>=2&&plan.complete);
 assert.equal(plan.steps[0].to.kind,'fairway');
 assert(plan.steps[0].to.margin>=5);
 for(const step of plan.steps){
  const {x,y}=step.to;assert(!(x>=155&&x<195&&y>=245&&y<285));assert(!(x>=125&&x<140&&y>=320&&y<350));
  assert(step.to.kind==='fairway'||step.to.kind==='green');
 }
 assert.equal(plan.steps.at(-1).to.kind,'green');
 assert.equal(X.terrainHolePlan(shots,g,4,null,200,null),null);
 const invalid={...g,points:[g.points[0],{index:1,x:175,y:300},g.points[2]]};assert.equal(X.terrainScale(shots,invalid),null);
 fill(0,0,w,h,[40,90,34]);const dark=X.terrainRaster(buf,w,h,g,scale,shots);
 assert.equal(X.terrainHolePlan(shots,g,4,null,200,dark).steps.length,0);
 console.log('R26 terrain safety candidate tests passed');
}

// R27 — known-map reference candidates remain usable without canvas/CORS.
{
 const ref=require('./terrain-reference.js'),entries=Object.entries(ref);
 assert.equal(entries.length,18);
 for(const [image,r] of entries){
  assert.match(image,/^https:\/\/i\.gzcdn\.net\/images\/cc\/yardage\/entire\//);
  const g={image,cup:{x:r.pin[0],y:r.pin[1]},points:[{index:0,x:175,y:450}]};
  const shots=[{mapFrame:{courseId:'100001080',hole:r.hole}}];
  const t=X.referenceTerrain(shots,g,r.scale,ref);
  assert(t&&t.greenCount>0&&t.fairwayCount>0&&t.source==='reference');
  assert(t.candidates.every(c=>c.kind==='green'?c.margin>=3.5:c.margin>=5));
  assert.equal(X.referenceTerrain(shots,{...g,cup:{x:g.cup.x+10,y:g.cup.y}},r.scale,ref),null);
  assert.equal(X.referenceTerrain(shots,g,r.scale*1.1,ref),null);
  const q=t.candidates.find(c=>c.kind==='fairway');
  const blocked=X.referenceTerrain([{...shots[0],ground:'벙커'}],{...g,points:[...g.points,{...q,index:1}]},r.scale,ref);
  assert(blocked.candidates.every(c=>Math.hypot(c.x-q.x,c.y-q.y)*r.scale>=6));
 }
 console.log('R27 18 derived map reference and guard tests passed');
}
