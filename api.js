'use strict';
// Independent adapter, based on observed public source paths. No credentials or guessed routes.
const Fairway='https://fairway.golfzon.com/v1/tournament/';
// Only verified course-specific assumptions are registered. January's ID was confirmed by the operator.
const TED_EVENTS=Object.freeze({
 '1340303':Object.freeze({label:'2026년 12월 TED',courseId:'100000823',courseOrder:Object.freeze(['PINE','LAKE']),excludedHoles:Object.freeze([7,15]),mapCalibration:true}),
 '1354834':Object.freeze({label:'2027년 1월 TED',venue:'군산CC',teeRules:Object.freeze({men:'black',women:'white'}),courseId:null,courseOrder:null,excludedHoles:Object.freeze([]),mapCalibration:false})
});
const DEFAULT_TED_EVENT='1354834';
function resolveTedEvent(value){return Object.hasOwn(TED_EVENTS,String(value))?String(value):DEFAULT_TED_EVENT;}
function eventConfig(id){return TED_EVENTS[String(id)]||null;}
function eventName(id,summary){return String(summary?.wtmName||eventConfig(id)?.label||'골프존 대회 '+id);}

// R19: in-memory diagnostics for actual selected-event requests, never persist URLs or IDs.
const connectionLabels={summary:'대회 요약',rank:'순위',card:'스코어카드',course:'코스 제원',mapping:'홀 맵 연결',image:'지도 이미지',shot:'샷 좌표'};
let connectionState=null;
function resetConnectionDiagnostics(onChange=()=>{}){
 connectionState={onChange,rows:Object.fromEntries(Object.keys(connectionLabels).map(k=>[k,{ok:0,error:0,empty:0,pending:0,last:'',at:null}]))};onChange();
}
function connectionReport(){
 return Object.entries(connectionLabels).map(([key,label])=>({key,label,...(connectionState?.rows[key]||{ok:0,error:0,empty:0,pending:0,last:'',at:null})}));
}
function connectionReason(error){
 const msg=String(error?.message||'');
 if(/^HTTP \d{3}$/.test(msg))return msg;
 if(/TIMEOUT/.test(msg))return '시간 초과';
 if(msg==='NETWORK/CORS')return '네트워크/CORS (구분 불가)';
 if(msg==='CANCELLED')return '조회 취소';
 if(/JSON/.test(msg))return 'JSON 오류';
 return '응답 또는 검증 실패';
}
function recordConnection(key,state,detail=''){
 const owner=connectionState,row=owner?.rows[key];if(!row)return;
 row[state]++;row.last=detail;row.at=Date.now();owner.onChange();
}
async function observeConnection(key,task,inspect){
 const owner=connectionState,row=owner?.rows[key];
 if(row){row.pending++;owner.onChange();}
 try{const value=await task();
  if(row&&connectionState===owner){const result=inspect(value);row[result.state]++;row.last=result.detail;row.at=Date.now();}
  return value;
 }catch(e){if(row&&connectionState===owner&&e?.message!=='CANCELLED'){row.error++;row.last=connectionReason(e);row.at=Date.now();}throw e;}
 finally{if(row&&connectionState===owner){row.pending--;owner.onChange();}}
}
function inspectRankingConnection(key,value){
 const d=value?.data;
 if(key==='summary')return {state:Array.isArray(d?.ccInfo)&&d.ccInfo.length&&d.ccInfo[0]?.tsCode?'ok':'error',detail:'대회 요약 구조 확인'};
 if(key==='rank')return {state:!Array.isArray(d)?'error':d.length?'ok':'empty',detail:Array.isArray(d)?'응답 '+d.length+'행':'순위 구조 불일치'};
 return {state:d?.scorecardInfo&&Array.isArray(d?.scorecardHole)&&d.scorecardHole.length===18?'ok':'error',detail:Array.isArray(d?.scorecardHole)?'응답 '+d.scorecardHole.length+'홀':'카드 구조 불일치'};
}
// Shared limit across ranking, scorecards, shot, course and video metadata APIs.
// A cancelled queued operation never starts a network request.
let apiActive=0;
const apiQueue=[];
function drainApiQueue(){
 while(apiActive<3&&apiQueue.length){
  const job=apiQueue.shift();job.signal?.removeEventListener('abort',job.cancel);
  if(job.signal?.aborted){job.reject(Error('CANCELLED'));continue;}
  apiActive++;
  Promise.resolve().then(job.task).then(job.resolve,job.reject).finally(()=>{apiActive--;drainApiQueue();});
 }
}
function withApiSlot(task,signal){
 if(signal?.aborted)return Promise.reject(Error('CANCELLED'));
 return new Promise((resolve,reject)=>{
  const job={task,signal,resolve,reject,cancel:()=>{const i=apiQueue.indexOf(job);if(i>=0){apiQueue.splice(i,1);reject(Error('CANCELLED'));}}};
  signal?.addEventListener('abort',job.cancel,{once:true});
  apiQueue.push(job);drainApiQueue();
 });
}
function request(path){return withApiSlot(()=>requestRanking(path));}
async function requestRanking(path){
 const ctrl=new AbortController(),t=setTimeout(()=>ctrl.abort(),12000);
 try{
  let r;try{r=await fetch(Fairway+path,{signal:ctrl.signal,credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer'});}catch(e){throw Error(ctrl.signal.aborted?'TIMEOUT (12초)':'NETWORK/CORS');}
  if(!r.ok)throw Error('HTTP '+r.status);
  try{return await r.json()}catch(e){throw Error(ctrl.signal.aborted?'TIMEOUT (12초)':'JSON 응답 오류');}
 }finally{clearTimeout(t);}
}

const ShotEndpoint='https://lobby.golfzon.com/v1/dotcom/scorecard/score/target/';

function describeFields(payload){
 const fields=new Map(),containers=/^(data|result|record|records|shot|shots|shotData|shotInfo|ball|ballData|ballInfo|club|clubData|clubInfo|swing|swingData|swingInfo|flight|flightData|trajectory|metrics|measurement|measurements|detail|details|items|list|statistics|stats|position|coordinates|launch|spin|sensor|sensorData|ccInfo|scorecardInfo|scorecardHole|scorecardExtremePenaltyHole|ranks|holeInfoList)$/i;
 const safeKey=k=>/^[A-Za-z][A-Za-z0-9_]{0,47}$/.test(k);
 const candidate=k=>/flight|curve|curvature|trajectory|shape|direction|azimuth|spin|launch|angle|speed|carry|apex|height|club|face|path|handed|shotType|ballType|distance/i.test(k)&&!/image|movie|video|file|url|link|token|password|secret|user|nick|email|phone|address|id$|key$/i.test(k);
 let nodes=0,limited=false,omitted=0;
 function visit(v,path,depth,expand){
  if(++nodes>3000){limited=true;return;}
  const type=v===null?'null':Array.isArray(v)?'array':typeof v;
  if(!fields.has(path)){if(fields.size>=250){limited=true;return;}fields.set(path,{path,types:new Set(),count:0,nonNull:0,candidate:candidate(path.split('.').at(-1).replace(/\[\]$/,''))});}
  const field=fields.get(path);field.types.add(type);field.count++;if(type!=='null')field.nonNull++;
  if(depth>=4){if(type==='array'||type==='object')limited=true;return;}
  if(type==='array'){if(!expand)return;if(v.length>64)limited=true;for(const x of v.slice(0,64))visit(x,path+'[]',depth+1,true);}
  else if(type==='object'&&expand){
   const keys=Object.keys(v);if(keys.length>100)limited=true;
   for(const k of keys.slice(0,100)){
    if(!safeKey(k)){omitted++;continue;}
    visit(v[k],path+'.'+k,depth+1,containers.test(k));
   }
  }
 }
 visit(payload,'$',0,true);
 return {fields:[...fields.values()].map(f=>({path:f.path,types:[...f.types].sort(),count:f.count,nonNull:f.nonNull,candidate:f.candidate})).sort((a,b)=>a.path.localeCompare(b.path)),limited,omitted};
}

// Schema-only response audit. Counts are observed key occurrences, not complete data availability.
function createFieldAudit(){
 const groups=new Map();
 return {record(label,payload){
  const d=describeFields(payload);let g=groups.get(label);
  if(!g){g={responses:0,limited:false,omitted:0,fields:new Map()};groups.set(label,g);}
  g.responses++;g.limited||=d.limited;g.omitted+=d.omitted;
  for(const f of d.fields){let v=g.fields.get(f.path);
   if(!v){if(g.fields.size>=250){g.limited=true;continue;}v={path:f.path,types:new Set(),count:0,nonNull:0,candidate:f.candidate};g.fields.set(f.path,v);}
   for(const t of f.types)v.types.add(t);v.count+=f.count;v.nonNull+=f.nonNull;
  }
 },report(){return {schemaVersion:1,scope:'조회된 응답의 필드 구조만 · 값/식별자 제외',groups:[...groups].map(([label,g])=>({label,responses:g.responses,limited:g.limited,omitted:g.omitted,fields:[...g.fields.values()].map(f=>({...f,types:[...f.types].sort()})).sort((a,b)=>a.path.localeCompare(b.path))})).sort((a,b)=>a.label.localeCompare(b.label))};}};
}
function courseCandidate(cards){
 if(!Array.isArray(cards)||!cards.length)return null;
 const normalize=c=>{const id=decimalId(c?.ccNo),names=[c?.outCourse,c?.inCourse];return id&&names.every(x=>typeof x==='string'&&x.trim()&&x.length<=80)&&names[0].trim()!==names[1].trim()?{courseId:id,courseOrder:names.map(x=>x.trim())}:null;};
 const first=normalize(cards[0]);return first&&cards.every(c=>JSON.stringify(normalize(c))===JSON.stringify(first))?first:null;
}
// Public course catalog entry is not evidence of the selected tournament course.
const PUBLIC_COURSES=Object.freeze({'100001080':Object.freeze({name:'군산 CC - 토너먼트',order:Object.freeze(['OUT','IN']),url:'https://www.golfzon.com/course/detail/100001080'}),'100001081':Object.freeze({name:'군산 CC - 전주/익산',order:Object.freeze(['전주','익산']),url:'https://www.golfzon.com/course/detail/100001081'})});
const courseText=x=>typeof x==='string'&&x.trim()&&x.trim().length<=80?x.trim():null;
const courseKey=x=>{const k=courseText(x)?.replace(/\s+/g,'').toLowerCase()??null;return k==='jeonju'?'전주':k==='iksan'?'익산':k;};
function discoverTournamentCourse(summary,cards=[]){
 const base={status:'unconfirmed',courseId:null,courseName:null,courseOrder:null,source:null};
 if(!Array.isArray(summary?.ccInfo)||summary.ccInfo.length!==1)return {...base,status:'multiple-or-missing'};
 const entry=summary.ccInfo[0],sources=[{kind:'대회 요약',row:entry},...cards.map(row=>({kind:'스코어카드',row}))];
 const ids=new Set(),orders=new Map(),names=new Map(),evidence=new Set(),outNames=new Map(),inNames=new Map();
 for(const {kind,row} of sources){
  if(!row||typeof row!=='object')continue;
  const id=decimalId(row.ccNo),name=courseText(row.ccName),out=courseText(row.outCourse),inC=courseText(row.inCourse);
  if(row.ccNo!=null&&!id)return {...base,status:'conflict'};
  if(id){ids.add(id);evidence.add(kind);}
  if(name){names.set(courseKey(name),name);evidence.add(kind);}
  if(out){outNames.set(courseKey(out),out);evidence.add(kind);}if(inC){inNames.set(courseKey(inC),inC);evidence.add(kind);}if(out&&inC){if(courseKey(out)===courseKey(inC))return {...base,status:'conflict'};orders.set(JSON.stringify([courseKey(out),courseKey(inC)]),[out,inC]);}
 }
 if(ids.size>1||orders.size>1||outNames.size>1||inNames.size>1)return {...base,status:'conflict'};
 const specific=[...names.values()].filter(n=>courseKey(n)!=='군산cc');
 if(specific.length>1||names.size>1&&specific.some(n=>!courseKey(n).startsWith('군산cc')))return {...base,status:'conflict'};
 const name=specific[0]??[...names.values()][0]??null;
 const out=[...outNames.values()][0],inC=[...inNames.values()][0],order=out&&inC?[out,inC]:null;if(order&&courseKey(out)===courseKey(inC))return {...base,status:'conflict'};
 // Exact public title can identify course ID; venue alone never does.
 const namedCatalog=Object.entries(PUBLIC_COURSES).find(([,c])=>courseKey(c.name)===courseKey(name));
 const id=[...ids][0]??namedCatalog?.[0]??null;
 if(namedCatalog&&id!==namedCatalog[0])return {...base,status:'conflict'};
 const catalog=PUBLIC_COURSES[id];
 if(catalog&&name&&courseKey(name)!=='군산cc'&&courseKey(name)!==courseKey(catalog.name))return {...base,status:'conflict'};
 if(catalog&&order&&order.some(n=>!catalog.order.some(c=>courseKey(n)===courseKey(c))))return {...base,status:'conflict'};
 return {status:id?'identified':'unconfirmed',courseId:id,courseName:name??catalog?.name??null,courseNameSource:name?'API':catalog?'공개 코스 정보':null,courseOrder:order,source:[...evidence].join(' + ')||null};
}
function validateCourseGroups(groups,pars,order,courseId=null){
 const all=groups.flat(),hasMeta=all.some(h=>h?.holeNo!=null||h?.courseTypeOrder!=null||h?.ciCode!=null);
 if(hasMeta&&all.every(h=>h?.holeNo!=null&&h?.courseTypeOrder!=null&&h?.ciCode!=null)){
  if(courseId&&all.some(h=>decimalId(h.ciCode)!==String(courseId)))throw Error('코스 ID 불일치');
  const ids=groups.map(g=>new Set(g.map(h=>Golf.num(h.courseTypeOrder))));
  if(ids.some(x=>x.size!==1)||new Set(ids.map(x=>[...x][0])).size!==2)throw Error('코스 그룹 번호 불일치');
  groups=groups.map(g=>g.slice().sort((a,b)=>Golf.num(a.holeNo)-Golf.num(b.holeNo)));
  if(groups.some(g=>g.some((h,i)=>Golf.num(h.holeNo)!==i+1)))throw Error('홀 번호 불일치');
 }
 const matches=g=>g.flat().every((h,i)=>Golf.num(h?.basicPar)===pars[i]);
 const labels=groups.map(g=>{const names=new Set(g.map(h=>courseKey(h?.courseName)));return names.size===1?[...names][0]:null;});
 if(labels.every(Boolean)&&new Set(labels).size===2&&order){
  const keys=order.map(courseKey);if(keys.some(n=>!labels.includes(n)))throw Error('코스명/순서 검증 불가 · 전장 보류');
  const ordered=keys.map(n=>groups[labels.indexOf(n)]);if(!matches(ordered))throw Error('코스 Par 배열 불일치');return ordered;
 }
 // Explicit ID and unique 18-hole Par order: no assumed A/B order or old calibration.
 const possibilities=[groups,[groups[1],groups[0]]].filter(matches);
 if(possibilities.length!==1)throw Error('코스명/순서 검증 불가 · 전장 보류');
 if(order&&labels.some(Boolean)){
  const selected=possibilities[0];if(selected.some((g,i)=>{const label=labels[groups.indexOf(g)];return label&&label!==courseKey(order[i]);}))throw Error('코스명/순서 검증 불가 · 전장 보류');
 }
 return possibilities[0];
}
function shotPosition(x,y){
 const a=Golf.num(x),b=Golf.num(y);
 return a!==null&&b!==null&&Math.abs(a)<=1e7&&Math.abs(b)<=1e7?[a,b]:null;
}
// Export only numerical coordinate candidates, never arbitrary course API fields.
function courseCoordinateCandidates(h){
 const out={};
 const axis=/^(?:(?:black|back|white|lady|red|front|tee|green|pin|hole|cup|center|map|world|origin|start|end|target|landing|fairway)(?:Tee|Position|Pos|Point|Coord|Coordinate|Center|Map|World)?)*(?:X|Y|Z)$/i;
 const branch=/^(?:black|back|white|lady|red|front|tee|green|pin|hole|cup|center|map|world|origin|start|end|target|landing|fairway)(?:Tee|Position|Pos|Point|Coord|Coordinate|Center|Map|World|Info|List)?$/i;
 const numeric=x=>(typeof x==='number'||typeof x==='string'&&/^-?\d+(?:\.\d+)?$/.test(x))&&Number.isFinite(Number(x))&&Math.abs(Number(x))<=1e7;
 function scan(obj,path,depth){
  if(!obj||typeof obj!=='object'||Array.isArray(obj)||depth>3)return;
  for(const [k,v] of Object.entries(obj)){
   if(Object.keys(out).length>=100)break;
   const key=path?path+'.'+k:k;
   if(axis.test(k)&&numeric(v))out[key]=Number(v);
   else if(branch.test(k)&&v&&typeof v==='object'&&!Array.isArray(v))scan(v,key,depth+1);
   else if(branch.test(k)&&Array.isArray(v)&&v.length>=2&&v.length<=3&&v.every(numeric))out[key]=v.map(Number);
  }
 }
 scan(h,'',0);return out;
}
function courseMapUrl(path){
 if(typeof path!=='string'||!/^\/[A-Za-z0-9_/-]+\.(?:jpg|jpeg|png|webp)$/i.test(path)||path.length>400||path.includes('//'))return null;
 return 'https://i.gzcdn.net/images/cc'+path;
}
// Recorded shot map metadata: use the exact image returned with the round, not a guessed course map.
function recordedMapFrame(x){
 const path=x?.yardageImage,code=decimalId(x?.ciCode),hole=Golf.num(x?.holeNo),right=Golf.num(x?.mapRight),bottom=Golf.num(x?.mapBottom);
 const cup=shotPosition(x?.holeX,x?.holeY);
 if(!code||!Number.isInteger(hole)||hole<1||hole>18||!cup||typeof path!=='string'||!/^\/images\/cc\/[A-Za-z0-9_/-]+\.(jpg|jpeg|png|webp)$/i.test(path)||path.includes('//')||path.length>400)return null;
 // The observed R yardage format encodes pixels; other software/coordinate formats are not inferred.
 if(Golf.num(x.mapLeft)!==0||Golf.num(x.mapTop)!==0||right!==232||bottom!==357)return null;
 return {courseId:code,hole,width:right,height:bottom,image:'https://i.gzcdn.net'+path,cup};
}
function requestShot(ref,no,signal,inspect=false,audit=null){
 const task=()=>withApiSlot(()=>requestShotCore(ref,no,signal,inspect,audit),signal);
 return inspect?task():observeConnection('shot',task,rows=>{const n=rows.filter(x=>x.position).length,tee=rows.some(x=>x.teePosition);return {state:!rows.length?'empty':n?'ok':'error',detail:'도달 X/Y '+n+'/'+rows.length+'개 · 티 '+(tee?'있음':'없음')};});
}
async function requestShotCore(ref,no,signal,inspect=false,audit=null){
 const ctrl=new AbortController(),abort=()=>ctrl.abort();
 if(signal?.aborted)throw Error('CANCELLED');
 signal?.addEventListener('abort',abort,{once:true});
 const timer=setTimeout(abort,12000);
 try{
  let response;try{response=await fetch(ShotEndpoint+encodeURIComponent(ref.pg)+'/course/'+encodeURIComponent(ref.uid)+'/record/'+no+'/list',{signal:ctrl.signal,credentials:'omit',cache:'no-store'});}catch(e){throw Error(signal?.aborted?'CANCELLED':ctrl.signal.aborted?'TIMEOUT':'NETWORK/CORS');}
  if(!response.ok)throw Error('HTTP '+response.status);
  let data;try{data=await response.json()}catch(e){throw Error('JSON 오류')}
  if(!Array.isArray(data)||data.length>64||data.some(x=>!x||typeof x!=='object'||Array.isArray(x)))throw Error('샷 응답 형식 미확인');
  if(audit)audit.record('홀별 샷 목록',data);if(inspect)return describeFields(data);
  return data.map(x=>{const d=Golf.num(x.distance),remain=Golf.num(x.remain),ord=typeof x.shot==='string'&&/^[1-9]\d?(?:st|nd|rd|th)$/.test(x.shot)?Number.parseInt(x.shot,10):null;const pos=shotPosition(x.x,x.y),tee=shotPosition(x.teeX,x.teeY),frame=recordedMapFrame(x);return {distance:d!==null&&d>=0?d:null,ground:typeof x.ground==='string'?x.ground.slice(0,100):'',...(remain!==null&&remain>=0&&remain<=1000?{remain}:{}),...(ord!==null&&ord<=64?{ordinal:ord}:{}),...(pos?{position:pos}:{}),...(tee?{teePosition:tee}:{}),...(frame?{mapFrame:frame}:{})};});
 }finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
}
function createTeeSource(refs,excludedHoles=[7,15],audit=null){
 // Per-hole normalized ordered shot lists shared by all selected-player analysis modes.
 // Identifiers remain only in this closure, and are not persisted.
 const cache=new Map();
 async function loadHoles(name,mode,progress=()=>{},signal,only=null){
  const ref=refs.get(name);if(!ref?.uid)throw Error('샷 조회 정보 없음');
  if(signal?.aborted)throw Error('CANCELLED');
  const holes=ref.holes.filter(h=>!excludedHoles.includes(h.no)&&(mode!=='tee'||h.par>=4)&&(only===null||h.no===only));
  let cursor=0,done=0;const rows=[];
  async function worker(){
   while(cursor<holes.length&&!signal?.aborted){
    const h=holes[cursor++],key=JSON.stringify([name,h.no]);let shots=[],status='empty',reason='';
    try{
     shots=cache.get(key)||await requestShot(ref,h.no,signal,false,audit);
     if(signal?.aborted)return;
     if(shots.length){status='ok';if(shots.every(x=>x.distance!==null&&x.ground))cache.set(key,shots);}
    }catch(e){if(signal?.aborted)return;status='error';reason=e.message;}
    rows.push({no:h.no,par:h.par,score:h.score,putts:h.putts,status,reason,shots});
    progress(++done,holes.length);
   }
  }
  await Promise.all(Array.from({length:3},worker));if(signal?.aborted)throw Error('CANCELLED');
  rows.sort((a,b)=>a.no-b.no);return {rows,expected:holes.length};
 }
 return {
  available:name=>!!refs.get(name)?.uid,
  maxDistance:name=>refs.get(name)?.maxDistance??null,
  async loadHole(name,no,signal){
   const ref=refs.get(name);
   if(!ref?.uid||!Number.isInteger(no)||excludedHoles.includes(no)||!ref.holes.some(h=>h.no===no))throw Error('조회 가능한 홀 없음');
   const data=await loadHoles(name,'all',()=>{},signal,no);
   return data.rows[0];
  },
  async inspect(name,no,signal){
   const ref=refs.get(name);if(!ref?.uid||!ref.holes.some(h=>h.no===no))throw Error('샷 조회 정보 없음');
   return requestShot(ref,no,signal,true,audit);
  },
  async load(name,progress,signal){
   const data=await loadHoles(name,'tee',progress,signal);
   return {...data,rows:data.rows.map(({shots,...r})=>({...r,distance:shots[0]?.distance??null,ground:shots[0]?.ground??''}))};
  },
  loadApproach:(name,progress,signal)=>loadHoles(name,'all',progress,signal),
  loadPutting:(name,progress,signal)=>loadHoles(name,'all',progress,signal)
 };
}

const NasmoEndpoint='https://lobby.golfzon.com/v1/dotcom/nasmo/';
const NasmoCDN='https://nasmothumbnail.golfzon.com/';
const CourseEndpoint='https://lobby.golfzon.com/v1/dotcom/courses/course/';
const decimalId=x=>{const s=String(x??'');return /^\d{1,20}$/.test(s)?s:null;};
function playerAvatar(id){const n=decimalId(id);return n?'https://i.gzcdn.net/nickimage/'+Number(n.slice(-2))+'/'+n+'_N.jpg':null;}
function mediaPath(path){
 if(typeof path!=='string'||!path||path.length>2000||/^[a-z][a-z0-9+.-]*:|^\/\/|\\|[\u0000-\u0020]/i.test(path))return null;
 try{const u=new URL(path,NasmoCDN);return u.origin===new URL(NasmoCDN).origin&&u.pathname!=='/'?u.href:null;}catch(e){return null;}
}
function publicJson(url,signal){return withApiSlot(()=>publicJsonCore(url,signal),signal);}
async function publicJsonCore(url,signal){
 const ctrl=new AbortController(),abort=()=>ctrl.abort();if(signal?.aborted)throw Error('CANCELLED');signal?.addEventListener('abort',abort,{once:true});const timer=setTimeout(abort,12000);
 try{let r;try{r=await fetch(url,{credentials:'omit',cache:'no-store',signal:ctrl.signal,referrerPolicy:'no-referrer'});}catch(e){throw Error(signal?.aborted?'CANCELLED':ctrl.signal.aborted?'TIMEOUT':'NETWORK/CORS');}if(!r.ok)throw Error('HTTP '+r.status);try{return await r.json()}catch(e){throw Error('JSON 오류')}}
 finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
}
function createMediaSource(refs,wtm,candidate=null,audit=null){
 const lists=new Map(),details=new Map(),config=eventConfig(wtm),known=!!config?.courseId,courseId=known?config.courseId:candidate?.courseId,courseOrder=known?config.courseOrder:candidate?.courseOrder;
 return {
  courseAvailable:!!courseId,courseId:courseId||null,courseOrder,courseCandidate:!known&&!!courseId,
  avatar:name=>refs.get(name)?.avatar??null,
  available:name=>!!refs.get(name)?.pg&&!!refs.get(name)?.user,
  async list(name,signal){
   const r=refs.get(name);if(!r?.pg||!r?.user)throw Error('나스모 조회 정보 없음');if(signal?.aborted)throw Error('CANCELLED');
   if(lists.has(name))return lists.get(name);
   const data=await publicJson(NasmoEndpoint+'tournament/'+r.pg+'/'+r.user,signal);
   if(signal?.aborted)throw Error('CANCELLED');if(!Array.isArray(data)||data.length>200)throw Error('나스모 목록 형식 미확인');if(audit)audit.record('나스모 목록',data);
   const seen=new Set(),clips=[];
   for(const h of data){const no=Golf.num(h?.holeNo);if(!Number.isInteger(no)||no<1||no>18)continue;for(const raw of [h.nasmoSeq,h.tournamentNasmoSeq]){const seq=decimalId(raw);if(seq&&!seen.has(seq)){seen.add(seq);clips.push({seq,no});}}}
   clips.sort((a,b)=>a.no-b.no||a.seq.localeCompare(b.seq,undefined,{numeric:true}));lists.set(name,clips);return clips;
  },
  async detail(name,seq,signal){
   if(signal?.aborted)throw Error('CANCELLED');
   const item=lists.get(name)?.find(x=>x.seq===seq);if(!item)throw Error('선택 영상 없음');
   const key=JSON.stringify([name,seq]);if(details.has(key))return details.get(key);
   const d=await publicJson(NasmoEndpoint+seq,signal);if(signal?.aborted)throw Error('CANCELLED');
   if(!d||typeof d!=='object'||Array.isArray(d))throw Error('영상 상세 형식 미확인');if(audit)audit.record('나스모 상세',d);
   const movie=mediaPath(d.moviePath),image=mediaPath(d.imagePath),no=Golf.num(d.holeNo);
   if(d.holeNo!=null&&(no===null||no!==item.no))throw Error('영상 정보 미확인 또는 홀 불일치');
   const carry=Golf.num(d.carry),club=['DRIVER','WOOD','UTILITY','IRON','WEDGE','PUTTER'].includes(d.clubType)?d.clubType:null;
   // Official public web mapping: 0 unknown, 1 straight, 2 slice, 3 hook.
   const flight=typeof d.ballFlight==='number'&&[1,2,3].includes(d.ballFlight)?d.ballFlight:null;
   const out={no:item.no,movie,image,club,carry:carry!==null&&carry>=0?carry:null,flight};
   // Do not cache malformed playback URLs or incomplete observations.
   if(movie&&club&&out.carry!==null&&out.carry>0)details.set(key,out);return out;
  },
  async clip(name,seq,signal){
   const out=await this.detail(name,seq,signal);
   if(!out.movie)throw Error('영상 정보 미확인 또는 홀 불일치');return out;
  },
  async holeClips(name,no,signal){
   if(!Number.isInteger(no)||no<1||no>18)throw Error('홀 번호 오류');
   const list=await this.list(name,signal),eligible=list.filter(x=>x.no===no),items=eligible.slice(0,8);
   const rows=[];let cursor=0;
   const worker=async()=>{while(cursor<items.length&&!signal?.aborted){
    const index=cursor++,item=items[index];
    try{const d=await this.detail(name,item.seq,signal);if(!signal?.aborted)rows.push({index,seq:item.seq,no,club:d.club,carry:d.carry,playable:!!d.movie,status:'ok'});}
    catch(e){if(!signal?.aborted)rows.push({index,seq:item.seq,no,club:null,carry:null,playable:false,status:'error'});}
   }};
   await Promise.all(Array.from({length:3},worker));if(signal?.aborted)throw Error('CANCELLED');
   return {listed:eligible.length,requested:items.length,rows:rows.sort((a,b)=>a.index-b.index)};
  },
  async statistics(name,progress=()=>{},signal){
   const list=await this.list(name,signal),items=list.slice(0,36),rows=[];
   let cursor=0,done=0;
   const worker=async()=>{while(cursor<items.length&&!signal?.aborted){
    const item=items[cursor++];let row;
    try{const d=await this.detail(name,item.seq,signal);row={no:item.no,status:'ok',club:d.club,carry:d.carry,flight:d.flight};}
    catch(e){if(signal?.aborted)return;row={no:item.no,status:'error',club:null,carry:null,flight:null};}
    if(signal?.aborted)return;rows.push(row);progress(++done,items.length);
   }};
   await Promise.all(Array.from({length:3},worker));if(signal?.aborted)throw Error('CANCELLED');
   return {listed:list.length,requested:items.length,rows};
  },
  async inspect(name,no,signal){
   const r=refs.get(name);if(!r?.pg||!r?.user||!Number.isInteger(no)||no<1||no>18)throw Error('나스모 조회 정보 없음');
   const data=await publicJson(NasmoEndpoint+'tournament/'+r.pg+'/'+r.user,signal);
   if(signal?.aborted)throw Error('CANCELLED');
   if(!Array.isArray(data)||data.length>200)throw Error('나스모 목록 형식 미확인');if(audit)audit.record('나스모 목록',data);
   const list=describeFields(data),entry=data.find(h=>Golf.num(h?.holeNo)===no&&(decimalId(h?.nasmoSeq)||decimalId(h?.tournamentNasmoSeq)));
   const seq=entry&&(decimalId(entry.nasmoSeq)||decimalId(entry.tournamentNasmoSeq));
   if(!seq)return {list,detail:null,detailStatus:'선택 홀 영상 없음'};
   try{
    const raw=await publicJson(NasmoEndpoint+seq,signal);
    if(signal?.aborted)throw Error('CANCELLED');
    if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('영상 상세 형식 미확인');if(audit)audit.record('나스모 상세',raw);
    const hole=Golf.num(raw.holeNo);if(hole!==null&&hole!==no)throw Error('홀 불일치');
    return {list,detail:describeFields(raw),detailStatus:'선택 홀 첫 영상 1개'};
   }catch(e){if(signal?.aborted)throw Error('CANCELLED');return {list,detail:null,detailStatus:'상세 조회 실패 · '+e.message};}
  },
  async course(pars,signal,includeCoords=false){
   if(!courseId)throw Error('대회 코스 ID 미확인 · 전장 및 지도 보류');
   const data=await observeConnection('course',()=>publicJson(CourseEndpoint+encodeURIComponent(courseId)+'/details/hole-info',signal),d=>({state:Array.isArray(d?.holeInfoList)&&d.holeInfoList.length===2?'ok':'error',detail:Array.isArray(d?.holeInfoList)?'코스 그룹 '+d.holeInfoList.length+'개':'코스 구조 불일치'}));if(audit)audit.record('코스 제원',data);let groups=data?.holeInfoList;
   if(!Array.isArray(groups)||groups.length!==2||groups.some(g=>!Array.isArray(g)||g.length!==9)||pars.length!==18)throw Error('코스 구조 미확인');
   // Use explicit group labels when available, otherwise require unique matching 18-hole Par order.
   if(!known)groups=validateCourseGroups(groups,pars,courseOrder,courseId);
   const length=x=>{const n=Golf.num(x);return n!==null&&n>0&&n<=1000?n:null;};
   const rows=groups.flat().map((h,i)=>({no:i+1,par:Golf.num(h?.basicPar),black:length(h?.backTee),white:length(h?.whiteTee),red:length(h?.ladyTee),mapImage:courseMapUrl(h?.mapUrl),...(includeCoords?{coordinateCandidates:courseCoordinateCandidates(h)}:{})}));
   if(rows.some((h,i)=>h.par!==pars[i]))throw Error('코스 Par 배열 불일치');
   return rows;
  }
 };
}

/* Only explicit positive integer cumulative counts. Join by transient userNo,
 * or exact uniquely occurring nickname if a row has no userNo. Never sum
 * recordCount or infer missing participants from award rankings. */
// Authoritative count is present on each stroke ranking row (live probe 2026-12-04).
// Do not use partial award leaderboards or estimate individual counts.
function participationCounts(all,summary){
 const positive=x=>(typeof x==='number'||typeof x==='string'&&/^\d+$/.test(x))&&Number.isSafeInteger(Number(x))&&Number(x)>0?Number(x):null;
 const total=positive(summary?.roundCount),joinCount=positive(summary?.joinCount);
 const counts=all.map(r=>positive(r?.roundCount));
 const valid=counts.filter(n=>n!==null).length,sum=counts.reduce((n,x)=>n+(x??0),0);
 const unique=new Set(all.map(r=>r?.userNo==null?'':String(r.userNo)));
 const complete=Array.isArray(summary?.ccInfo)&&summary.ccInfo.length===1&&all.length>0&&valid===all.length&&unique.size===all.length&&!unique.has('')&&joinCount===all.length&&total!==null&&sum===total;
 return {counts:complete?counts:all.map(()=>null),complete,valid,total,joinCount,expected:all.length,source:'stroke'};
}


// Official event ranks are not derived from representative scorecards.
// The API returns at most an observed subset of ranked contestants, not all players.
function normalizeDistanceRank(data,type,all,names,courseOrder=['PINE','LAKE']){
 const number=x=>(typeof x==='number'||typeof x==='string'&&/^\d+(?:\.\d+)?$/.test(x))&&Number.isFinite(Number(x))?Number(x):null;
 const hole=number(data?.holeNo),course=data?.courseName;
 if(![1,2].includes(type)||!Number.isInteger(hole)||hole<1||hole>9||(typeof course!=='string'||!course.trim()||course.length>80||(courseOrder&&!courseOrder.includes(course)))||!Array.isArray(data.ranks)||data.ranks.length>100)throw Error('측정 순위 구조 또는 코스 미확인');
 const ids=new Map(all.map((p,i)=>[String(p.userNo),i])),seen=new Set();
 const rows=data.ranks.map(r=>{
  const i=r?.userNo==null?undefined:ids.get(String(r.userNo)),rank=number(r?.rank),distance=number(r?.distance);
  if(i===undefined||seen.has(i)||!Number.isInteger(rank)||rank<1||distance===null||distance<0)throw Error('측정 순위 데이터 불일치');
  seen.add(i);return {name:names[i],rank,distance};
 });
 rows.sort((a,b)=>a.rank-b.rank||(type===1?b.distance-a.distance:a.distance-b.distance));
 if(rows.some((r,i)=>i>0&&(type===1?r.distance>rows[i-1].distance:r.distance<rows[i-1].distance)))throw Error('측정 순위 거리 정합 오류');
 return {status:'ok',type,course,hole,overall:courseOrder?hole+courseOrder.indexOf(course)*9:null,rows};
}
async function loadDistanceRanks(ts,all,names,courseOrder=['PINE','LAKE'],fetchPage=request){
 return Promise.all([1,2].map(async type=>{
  try{const q=new URLSearchParams({tsCode:ts,type:String(type)});
   return normalizeDistanceRank((await fetchPage('rank/distance/'+encodeURIComponent(ts)+'/'+type+'?'+q)).data,type,all,names,courseOrder);
  }catch(e){return {status:'error',type};}
 }));
}

// Official tournament records: list coverage is not equivalent to all individual histories.
function officialCount(x){return (typeof x==='number'||typeof x==='string'&&/^\d+$/.test(x))&&Number.isSafeInteger(Number(x))&&Number(x)>=0?Number(x):null;}
function recordMatcher(all,names){
 const ids=new Map(all.map((p,i)=>[String(p.userNo),i]));
 return r=>{if(r?.userNo!=null){const i=ids.get(String(r.userNo));return i===undefined?null:names[i];}const n=r?.userNickname;if(typeof n!=='string'||!n.trim())return null;const hits=all.map((p,i)=>p.userNickname===n?i:-1).filter(i=>i>=0);return hits.length===1?names[hits[0]]:null;};
}
async function loadTournamentRecords(ts,s,all,names,fetchPage=request){
 const match=recordMatcher(all,names),total=officialCount(s.holeinoneCount),text=x=>typeof x==='string'?x.slice(0,100):'';
 const hole=async()=>{
  const rows=[],seen=new Set();let complete=false,status='ok';
  try{
   for(let page=1;page<=20;page++){
    const q=new URLSearchParams({tsCode:ts,rows:'50',page:String(page)});
    const data=(await fetchPage('rank/holeinone/course/'+encodeURIComponent(ts)+'?'+q)).data;
    if(!Array.isArray(data)||data.length>500)throw Error('invalid');
    if(!data.length){complete=true;break;}
    const signature=JSON.stringify(data);if(seen.has(signature)){status='partial';break;}seen.add(signature);
    for(const r of data){if(!r||typeof r!=='object')throw Error('invalid');const name=match(r),no=officialCount(r.holeNo);rows.push({name,course:text(r.courseName),hole:no!==null&&no>=1&&no<=18?no:null,date:text(r.holeinoneDate||r.recordDate||r.gameDate||r.regDate).replace('T',' ').slice(0,16)});}
    if(rows.length>1000){status='partial';break;}
    // A confirmed official total bounds the known list; never infer zero from a missing field.
    if(total!==null&&rows.length>=total){complete=rows.length===total;break;}
   }
  }catch(err){status=rows.length?'partial':'error';}
  complete=complete&&status==='ok'&&total!==null&&rows.length===total&&s.ccInfo?.length===1;
  return {status,rows,total,complete,matched:rows.filter(r=>r.name!==null).length};
 };
 const multi=async(mode,type)=>{
  try{const q=new URLSearchParams({recordType:String(type),tsCode:ts});const data=(await fetchPage('rank/multiple-record/'+encodeURIComponent(ts)+'/course/'+mode+'?'+q)).data;
   if(!Array.isArray(data)||data.length>500)throw Error('invalid');
   const seen=new Set(),rows=[];
   for(const r of data){const name=match(r),count=officialCount(r?.recordCount),rank=officialCount(r?.rank);if(count===null||rank===null||rank<1||name!==null&&seen.has(name))throw Error('invalid');if(name!==null)seen.add(name);rows.push({name,count,rank});}
   return {status:'ok',mode,type,rows:rows.sort((x,y)=>x.rank-y.rank)};
  }catch(err){return {status:'error',mode,type,rows:[]};}
 };
 const [holeinone,...multiple]=await Promise.all([hole(),...['best','accumulation'].flatMap(mode=>[1,2].map(type=>multi(mode,type)))]);
 return {holeinone,multiple};
}

// Probe beyond the summary count; neither a short page nor the summary is proof of exhaustion.
const MAX_RANK_PLAYERS=500, RANK_PAGE_SIZE=50, MAX_RANK_PAGES=501;
async function collectStrokeRanks(ts,summary,fetchPage=request){
 const all=[],keys=new Set();
 const n=Number(summary?.joinCount);
 const expected=summary?.ccInfo?.length===1&&Number.isSafeInteger(n)&&n>0?n:null;
 if(expected!==null&&expected>MAX_RANK_PLAYERS)throw Error('참가자 처리 상한 '+MAX_RANK_PLAYERS+'명 초과');
 let exhausted=false,termination='page-limit',pages=0;
 for(let page=1;page<=MAX_RANK_PAGES;page++){
  const q=new URLSearchParams({page:String(page),rows:String(RANK_PAGE_SIZE),orderType:'1',grade:'',gender:'',tsCode:ts});
  let data;
  try{pages++;data=(await fetchPage('rank/stroke/course/'+encodeURIComponent(ts)+'?'+q)).data;}catch(e){
   if(expected!==null&&all.length>=expected){termination='probe-error';break;}
   throw e;
  }
  if(!Array.isArray(data))throw Error('순위 응답 형식 변경');
  if(!data.length){exhausted=true;termination='empty';break;}
  if(expected!==null&&all.length>=expected&&data.every(p=>p?.userNo!=null&&p.pgCode!=null&&keys.has(String(p.userNo)))){termination='repeat';break;}
  for(const p of data){
   if(p?.userNo==null||p.pgCode==null)throw Error('라운드 키 없음');
   const k=String(p.userNo);
   if(keys.has(k))throw Error('페이지 중복 또는 베스트 순위 구조 불일치');
   keys.add(k);all.push(p);
   if(all.length>MAX_RANK_PLAYERS)throw Error('참가자 처리 상한 '+MAX_RANK_PLAYERS+'명 초과');
  }
 }
 if(!exhausted&&!['repeat','probe-error'].includes(termination))throw Error('페이지 제한 도달: 전체 조회 불확실');
 if(!all.length&&!(exhausted&&summary?.ccInfo?.length===1&&(summary.joinCount===0||summary.joinCount==='0')))throw Error('조회 가능한 참가자 없음');
 if(expected!==null&&all.length<expected)throw Error('공식 참가자 수와 순위 조회 인원 불일치: '+all.length+'/'+expected+'명');
 return {rows:all,pages,termination,complete:exhausted,expected};
}
async function loadBest(wtm,progress=()=>{},showNames=false,onRanking=()=>{},audit=null,onCourse=()=>{}){if(!/^\d+$/.test(wtm))throw Error('대회 번호 오류');
 const fetchPage=async path=>{const key=path.startsWith('info/')?'summary':path.startsWith('rank/stroke/')?'rank':path.startsWith('scorecard/')?'card':null;const r=await (key?observeConnection(key,()=>request(path),v=>inspectRankingConnection(key,v)):request(path));if(audit){const label=path.startsWith('info/')?'대회 요약':path.startsWith('rank/stroke/')?'스트로크 순위':path.startsWith('rank/holeinone/')?'홀인원':path.startsWith('rank/distance/')?'공식 거리 순위 '+path.split('/')[3].split('?')[0]:path.startsWith('rank/multiple-record/')?'공식 다기록 '+(path.includes('/best?')?'best':'accumulation')+' '+(new URLSearchParams(path.split('?')[1]).get('recordType')||''):path.startsWith('scorecard/')?'스코어카드':null;if(label)audit.record(label,r?.data);}return r;};
 const s=(await fetchPage('info/'+wtm+'/summary')).data;if(!s||!Array.isArray(s.ccInfo)||!s.ccInfo[0]?.tsCode)throw Error('코스 요약 구조 미확인');const ts=String(s.ccInfo[0].tsCode);const initialCourse=discoverTournamentCourse(s);onCourse(initialCourse);const pagination=await collectStrokeRanks(ts,s,fetchPage),all=pagination.rows;
 const config=eventConfig(wtm);
 if(!all.length)return {empty:true,courseInfo:initialCourse,eventName:eventName(wtm,s),ranking:[],message:'공식 참가자 0명 · 아직 완료된 기록이 없습니다.'};
 const pageNote='순위 '+pagination.pages+'페이지 확인 · '+({empty:'마지막 빈 페이지 확인',repeat:'추가 페이지 중복 반환(추가 인원 미확인)','probe-error':'추가 페이지 조회 실패(추가 인원 미확인)'}[pagination.termination]||'종료 미확인')+(pagination.expected!==null&&all.length!==pagination.expected?' · 공식 요약과 순위 인원 불일치':'');
 const base=all.map((p,i)=>showNames&&typeof p.userNickname==='string'&&p.userNickname.trim()?p.userNickname.trim().slice(0,75):'참가자 '+String(i+1).padStart(2,'0'));
 const reserved=new Set(base),used=new Set();
 const names=base.map((name,i)=>{let candidate=name;if(base.filter(x=>x===name).length>1||used.has(name)){let j=1;do{candidate=name+' (#'+(i+1)+(j===1?'':'-'+j)+')';j++;}while(reserved.has(candidate)||used.has(candidate));}used.add(candidate);return candidate;});
 const integer=(x,min=-Infinity)=>{const v=Golf.num(x);return Number.isInteger(v)&&v>=min?v:null;};
 const participation=participationCounts(all,s);
 if(!pagination.complete){participation.complete=false;participation.counts=all.map(()=>null);}
 const mediaRefs=new Map();const ranking=all.map((p,i)=>{const avatar=showNames?playerAvatar(p.userNo):null;if(showNames)mediaRefs.set(names[i],{avatar,pg:decimalId(p.pgCode),user:decimalId(p.userNo)});return {name:names[i],rank:integer(p.rank,1),score:integer(p.score),avatar,roundCount:participation.counts[i]};});
 const {counts,...participationMeta}=participation;
 onRanking(ranking,{eventName:eventName(wtm,s),joinCount:s.joinCount,roundCount:s.roundCount,participation:participationMeta});
 const [distanceRanks,tournamentRecords]=await Promise.all([loadDistanceRanks(ts,all,names,config?.courseOrder??null,fetchPage),loadTournamentRecords(ts,s,all,names,fetchPage)]);
 onRanking(ranking,{eventName:eventName(wtm,s),joinCount:s.joinCount,roundCount:s.roundCount,participation:participationMeta,distanceRanks,tournamentRecords});

 // No raw identifiers leave this transient scope; aliases not stable across requests.
 let next=0,failed=0;const rounds=[],cards=[],teeRefs=new Map(),failures=new Map();async function worker(){while(next<all.length){const i=next++,p=all[i];try{const data=(await fetchPage('scorecard/'+encodeURIComponent(p.pgCode)+'/'+encodeURIComponent(p.userNo))).data,si=data.scorecardInfo;const r=Golf.validate({player:names[i],roundKey:'best-'+(i+1),date:typeof si.gameDate==='string'?si.gameDate:'',officialRank:ranking[i].rank,avgDistance:si.avgDistance,fir:si.onFairway,gir:si.onGreen,holes:data.scorecardHole.map(h=>({no:h.holeNo,par:h.basicPar,score:h.score,putts:h.puttingCount}))});const rankScore=ranking[i].score;if(rankScore===null||Golf.metric(r).total!==rankScore)throw Error('순위/스코어 합계 불일치');rounds.push(r);cards.push({ccNo:si.ccNo,ccName:si.ccName,outCourse:si.outCourse,inCourse:si.inCourse});if((typeof si.userId==='string'&&si.userId.trim()&&si.userId.length<=256)||Number.isFinite(si.userId)){const max=Golf.num(si.maxDistance);teeRefs.set(r.player,{pg:String(p.pgCode),uid:String(si.userId),holes:r.holes,maxDistance:max!==null&&max>0?max:null})}else{const max=Golf.num(si.maxDistance);if(max!==null&&max>0)teeRefs.set(r.player,{pg:null,uid:null,holes:r.holes,maxDistance:max})}}catch(e){failed++;const reason=/^HTTP \d{3}$|^TIMEOUT \(12초\)$|^NETWORK\/CORS$|^JSON 응답 오류$|^순위\/스코어 합계 불일치$/.test(e.message)?e.message:'스코어카드 구조·유효성 오류';failures.set(reason,(failures.get(reason)||0)+1);}progress(rounds.length+failed,all.length)}}
 await Promise.all(Array.from({length:3},worker));const failureText=[...failures.entries()].sort((a,b)=>a[0].localeCompare(b[0])).map(([k,n])=>k+' '+n+'명').join(', ');if(!rounds.length)throw Error('유효한 스코어카드 없음'+(failureText?' ('+failureText+')':''));if(new Set(rounds.map(r=>r.holes.map(h=>h.par).join(','))).size!==1)throw Error('코스 Par 배열 불일치: 상세 비교 보류');rounds.sort((a,b)=>(a.officialRank??Infinity)-(b.officialRank??Infinity)||Number(a.roundKey.slice(5))-Number(b.roundKey.slice(5)));const courseInfo=discoverTournamentCourse(s,cards);onCourse(courseInfo);const snapshotEligible=pagination.complete&&showNames===true&&ranking.every(r=>r.rank!==null&&r.score!==null)&&failed===0&&rounds.length===all.length&&all.every(p=>typeof p.userNickname==='string'&&p.userNickname.trim().length>0&&p.userNickname.trim().length<=75)&&new Set(all.map(p=>p.userNickname.trim())).size===all.length;return {courseInfo,mediaSource:createMediaSource(mediaRefs,wtm,courseInfo.status==='identified'?courseInfo:null,audit),teeSource:createTeeSource(teeRefs,config?.excludedHoles??[],audit),snapshotEligible,ranking,participation:participationMeta,distanceRanks,tournamentRecords,dataset:Golf.dataset({schemaVersion:1,kind:'best',eventName:eventName(wtm,s),courseKey:ts,rounds}),message:`유효 ${rounds.length}/${all.length}명 · 실패 ${failed}명${failureText?' ('+failureText+')':''} · 공식 요약 참가 ${s.joinCount??'미확인'}명 · ${pageNote} · 전체 이력 아님 · 첫 번째 코스 기준 · 별칭/동명 구분 번호는 조회 순서 기준`};}



// R16: independent season comparison. Rank API for all months, scorecards only for the chosen account.
async function loadSeasonComparison(fetchPage=request){
 const ids=Object.keys(TED_EVENTS).sort((a,b)=>Number(a)-Number(b));
 const int=(v,min=-Infinity)=>{const n=Golf.num(v);return Number.isInteger(n)&&n>=min?n:null;};
 const months=await Promise.all(ids.map(async id=>{
  const label=eventConfig(id).label;
  try{
   const summary=(await fetchPage('info/'+id+'/summary')).data;
   if(!summary||!Array.isArray(summary.ccInfo)||summary.ccInfo.length!==1||!summary.ccInfo[0]?.tsCode)throw Error('단일 코스 확인 불가');
   const result=await collectStrokeRanks(String(summary.ccInfo[0].tsCode),summary,fetchPage);
   const rows=result.rows.map(p=>({key:decimalId(p.userNo),pg:decimalId(p.pgCode),name:typeof p.userNickname==='string'?p.userNickname.trim().slice(0,75):'',rank:int(p.rank,1),score:int(p.score)}));
   const scores=rows.map(r=>r.score).filter(Number.isFinite);
   const best=scores.length?Math.min(...scores):null;
   return {id,label,rows,summary:{id,label,complete:result.complete,observed:rows.length,expected:int(summary.joinCount,0),valid:scores.length,average:Golf.mean(scores),best,leaders:rows.filter(r=>r.score!==null&&r.score===best).map(r=>r.name||'닉네임 미확인')}};
  }catch(e){return {id,label,rows:[],summary:{id,label,error:true}};}
 }));
 const accounts=new Map();
 for(const m of months)for(const r of m.rows)if(r.key&&r.name){if(!accounts.has(r.key))accounts.set(r.key,{key:r.key,name:r.name,count:0});const a=accounts.get(r.key);a.name=r.name;a.count++;}
 const players=[...accounts.values()].sort((a,b)=>a.name.localeCompare(b.name,'ko')||b.count-a.count);
 const names=players.map(p=>p.name);
 const options=players.map((p,i)=>({index:i,name:p.name,label:p.name+(names.filter(n=>n===p.name).length>1?' (동명 '+(names.slice(0,i+1).filter(n=>n===p.name).length)+')':''),count:p.count}));
 const cache=new Map();
 async function player(index){
  if(!Number.isInteger(index)||!players[index])return [];
  if(cache.has(index))return cache.get(index);
  const key=players[index].key;
  const rows=await Promise.all(months.map(async m=>{
   const base={id:m.id,label:m.label,complete:m.summary.complete,observed:m.summary.observed};
   if(m.summary.error)return {...base,status:'error'};
   const r=m.rows.find(x=>x.key===key);
   if(!r)return {...base,status:m.summary.complete?'absent':'unknown'};
   const known={...base,status:'rank',name:r.name,rank:r.rank,score:r.score};
   if(!r.pg||r.score===null)return known;
   try{
    const data=(await fetchPage('scorecard/'+encodeURIComponent(r.pg)+'/'+encodeURIComponent(key))).data,si=data.scorecardInfo;
    const v=Golf.validate({player:r.name||'닉네임 미확인',roundKey:'season-'+m.id,date:typeof si.gameDate==='string'?si.gameDate:'',avgDistance:si.avgDistance,fir:si.onFairway,gir:si.onGreen,holes:data.scorecardHole.map(h=>({no:h.holeNo,par:h.basicPar,score:h.score,putts:h.puttingCount}))});
    const x=Golf.metric(v);if(x.total!==r.score)return known;
    return {...known,status:'card',distance:x.avgDistance>0?x.avgDistance:null,fir:x.fir,gir:x.gir,putts:x.putts,birdies:x.holes.filter(h=>h.score<0).length,parSave:x.parSave,three:x.three};
   }catch(e){return known;}
  }));
  // Only cache fully resolved scorecards and conclusively absent months; failed cards can be retried.
  if(rows.every(r=>r.status==='card'||r.status==='absent'))cache.set(index,rows);
  return rows;
 }
 return {months:months.map(m=>m.summary),options,player};
}
