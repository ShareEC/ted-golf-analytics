'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),Golf=require('./metrics.js'),X=require('./extras.js');
const api=fs.readFileSync(__dirname+'/api.js','utf8');
const {shotPosition,courseMapUrl,courseCoordinateCandidates}=new Function('Golf',api+';return {shotPosition,courseMapUrl,courseCoordinateCandidates}')(Golf);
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
