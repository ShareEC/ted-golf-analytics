'use strict';
let ranked=[], rankOrigin='', rankPartial=false, activeView='overview';
const viewKeys=['overview','personal','compare','course','season','info'];
const currentEventId=resolveTedEvent(new URLSearchParams(location.search).get('event'));
const currentEvent=eventConfig(currentEventId);
const prefKey='ted-golf-'+currentEventId+'-selection-v1';
const excludedShotHole=no=>currentEvent.excludedHoles.includes(no);
let lastPreference=null;
function readPreference(){try{return JSON.parse(sessionStorage.getItem(prefKey)||'null')||lastPreference}catch(e){return lastPreference}}
function savePreference(){if(!ds||ds.kind!=='best'||!ms?.length)return;lastPreference={view:activeView,player:ms[+$('player').value]?.player||null,rival:ms[+$('rival').value]?.player||null};try{sessionStorage.setItem(prefKey,JSON.stringify(lastPreference))}catch(e){/* blocked storage: in-memory only */}}
function restorePreference(){activeView='overview';if(ds.kind!=='best')return;const saved=readPreference();if(!saved)return;for(const id of ['player','rival']){const i=ms.findIndex(m=>m.player===saved[id]);if(i>=0)$(id).value=String(i)}if(viewKeys.includes(saved.view))activeView=saved.view;}
function switchView(key,scroll=true){if(!viewKeys.includes(key))return;restorePanel();if(!ms?.length&&!['overview','info','season'].includes(key))return;if(!ms?.length){$('views').hidden=key==='overview';$('dataInfoButton').textContent=key==='info'?'대회 현황':'데이터 안내';$('seasonEntry').textContent=key==='season'?'대회 현황':'시즌 비교';}if(key!=='personal'&&activeView==='personal'){for(const ctrl of [teeAbort,approachAbort,puttingAbort])ctrl?.abort();teeAbort=null;approachAbort=null;puttingAbort=null;for(const v of [teeView,approachView,puttingView])if(v?.busy){v.busy=false;v.message='탭 변경으로 조회 취소';}resetSampleAnalysis();resetHoleDetail();resetSchema();stopNasmo();renderShotPanels();if(mediaView){mediaView.seq=null;mediaView.message='';}renderMedia();}if(key!=='course'&&activeView==='course'){courseTeeAbort?.abort();stopStrategy();}activeView=key;$('rankPanel').hidden=key!=='overview'||!ranked.length;for(const page of document.querySelectorAll('[data-page]'))page.hidden=page.dataset.page!==key;for(const button of document.querySelectorAll('[data-view]'))button.setAttribute('aria-pressed',String(button.dataset.view===key));savePreference();if(scroll){$('dashboardScroll').scrollTop=0;window.scrollTo({top:0,left:0,behavior:'instant'});}if(key==='course'){loadCourseLengths();renderCourseTee();renderCourseStrategy();}if(key==='personal')renderShotPanels();}
function showRank(rows,origin,partial=false){ranked=rows;rankOrigin=origin;rankPartial=partial;$('rankPanel').hidden=!rows.length||(!$('views').hidden&&activeView!=='overview');renderRank();}


let officialDistanceRanks=null,officialTournamentRecords=null;
const multiLabels=['버디','파'];
function renderTournamentRecords(){
 const data=rankOrigin.startsWith('골프존')?officialTournamentRecords:null,root=$('officialRecordsPanel');root.hidden=!data;
 if(!data){$('officialHoleRows').innerHTML='';$('officialMultiRows').innerHTML='';return;}
 const h=data.holeinone;
 $('officialHoleCount').textContent='홀인원 '+(h.total===null?'미확인':h.total+'회');
 $('officialHoleNote').textContent=(h.complete?'공식 요약과 목록 수 일치':'목록 완전성 미확인')+' · 수신 '+h.rows.length+'건 · 선수 연결 '+h.matched+'건'+(h.status==='error'?' · 조회 실패':'');
 $('officialHoleRows').innerHTML=h.rows.length?'<div class="tablewrap"><table><thead><tr><th>달성자</th><th>코스 · 홀</th><th>일시</th></tr></thead><tbody>'+h.rows.map(r=>'<tr><td>'+esc(r.name??'선수 미연결')+'</td><td>'+esc([r.course,r.hole===null?'':r.hole+'H'].filter(Boolean).join(' · ')||'—')+'</td><td>'+esc(r.date||'—')+'</td></tr>').join('')+'</tbody></table></div>':'<p>'+(h.complete&&h.total===0?'홀인원 기록 없음':'상세 목록 미확인')+'</p>';
 const mode=$('officialMultiMode').value;
 $('officialMultiRows').innerHTML=data.multiple.filter(r=>r.mode===mode&&[1,2].includes(r.type)).map(r=>'<div class="distance-card"><h3>多'+multiLabels[r.type-1]+'</h3><p class="small">'+(r.status==='ok'?'공식 반환 목록 '+r.rows.length+'명':'조회 실패')+'</p>'+(r.rows.length?'<div class="tablewrap"><table><thead><tr><th>순위</th><th>선수</th><th>기록</th></tr></thead><tbody>'+r.rows.map(x=>'<tr><td>'+x.rank+'위</td><td>'+esc(x.name??'선수 미연결')+'</td><td>'+x.count+'개</td></tr>').join('')+'</tbody></table></div>':'<p>반환 기록 없음 또는 미확인</p>')+'</div>').join('');
}
// dashboard.js is loaded before app.js defines its $ helper.
document.getElementById('officialMultiMode').addEventListener('change',renderTournamentRecords);
function distanceEventsReady(){return rankOrigin.startsWith('골프존')&&Array.isArray(officialDistanceRanks);}
function distanceEventLabel(type){return type===1?'롱기스트':'니어리스트';}
function distanceHoleLabel(e){return e.course+' '+e.hole+'H'+(Number.isInteger(e.overall)?' · 전체 '+e.overall+'H':' · 전체 홀 번호 미확인');}
function renderDistanceEvents(){
 const live=distanceEventsReady(),p=ms?.[+$('player').value];
 $('officialDistancePanel').hidden=!live;
 $('personalDistancePanel').hidden=!live||!p||ds?.kind!=='best';
 $('courseDistancePanel').hidden=!live||ds?.kind!=='best';
 if(!live){for(const id of ['officialDistanceRanks','personalDistanceRows','courseDistanceRows'])$(id).innerHTML='';return;}
 $('officialDistanceRanks').innerHTML=officialDistanceRanks.map(e=>{
  const title=distanceEventLabel(e.type);
  if(e.status!=='ok')return '<div class="distance-card"><h3>'+title+'</h3><p class="small">공식 순위 조회 실패 · 해당 항목 보류</p></div>';
  return '<div class="distance-card"><h3>'+title+'</h3><p class="small">'+esc(distanceHoleLabel(e))+' · 공식 응답 '+e.rows.length+'명</p>'+(e.rows.length?'<div class="tablewrap"><table><thead><tr><th>순위</th><th>참가자</th><th>기록</th></tr></thead><tbody>'+e.rows.map(r=>'<tr><td>'+r.rank+'위</td><td>'+esc(r.name)+'</td><td>'+fmt(r.distance,2)+'m</td></tr>').join('')+'</tbody></table></div>':'<p>공식 순위 기록 없음</p>')+'</div>';
 }).join('');
 $('personalDistanceRows').innerHTML=officialDistanceRanks.map(e=>{
  const r=e.status==='ok'&&p?e.rows.find(x=>x.name===p.player):null;
  return kpi(distanceEventLabel(e.type),r?r.rank+'위':e.status==='ok'?'공식 순위권 외':'조회 보류',r?fmt(r.distance,2)+'m · '+distanceHoleLabel(e):e.status==='ok'?distanceHoleLabel(e)+' · 반환 목록 내 기록 없음':'공식 API 조회 실패');
 }).join('');
 $('courseDistanceRows').innerHTML=officialDistanceRanks.filter(e=>e.status==='ok').map(e=>kpi(distanceEventLabel(e.type)+' 측정 홀',Number.isInteger(e.overall)?e.overall+'H':e.hole+'H',distanceHoleLabel(e))).join('');
 $('courseDistancePanel').hidden=!live||ds?.kind!=='best'||!officialDistanceRanks.some(e=>e.status==='ok');
}
function courseDistanceLabel(no){return distanceEventsReady()&&ds?.kind==='best'?officialDistanceRanks.filter(e=>e.status==='ok'&&e.overall===no).map(e=>' <span class="distance-hole-tag">'+distanceEventLabel(e.type)+'</span>').join(''):'';}

let participationMeta=null;
function participationText(n){return Number.isSafeInteger(n)&&n>0?n+'회':'—';}
function participationReady(){return rankOrigin.startsWith('골프존')&&participationMeta?.complete===true&&ranked.length===participationMeta.joinCount&&ranked.every(r=>Number.isSafeInteger(r.roundCount)&&r.roundCount>0)&&ranked.reduce((n,r)=>n+r.roundCount,0)===participationMeta.total;}
function renderParticipation(){
 const root=$('participationSummary'),note=$('participationNote'),top=$('participationTop'),meta=participationMeta,live=rankOrigin.startsWith('골프존');
 root.hidden=!live||!meta;
 if(!live||!meta){note.textContent='';top.innerHTML='';$('participationKpis').innerHTML='';return;}
 if(!participationReady()){$('participationKpis').innerHTML='';top.innerHTML='';note.textContent='참여 기록 검증 보류 · 참가자 수 또는 참여 데이터 불일치 가능';return;}
 $('participationKpis').innerHTML=kpi('공식 참가자',meta.joinCount+'명','공식 대회 요약')+kpi('확인된 참가자',ranked.length+'명','스트로크 순위 API');
 note.textContent='공식 참가자 목록과 수신 인원 일치';
 top.innerHTML='';
}

const rankColumns=[['rank','순위','asc'],['name','참가자','asc'],['score','상대타수','asc'],['avgDistance','평균 비거리','desc'],['fir','FIR','desc'],['gir','GIR','desc'],['putts','퍼트','asc'],['roundCount','참여 횟수','desc']];
function rankColumn(key){return rankColumns.find(c=>c[0]===key)||rankColumns[0];}
function setRankSort(key,toggle=false){const col=rankColumn(key),same=$('rankSort').value===col[0];$('rankDirection').value=toggle&&same?($('rankDirection').value==='asc'?'desc':'asc'):col[2];$('rankSort').value=col[0];renderRank();}
function sortedRank(rows,metrics,key,direction){
 const value=r=>key==='rank'?r.rank:key==='name'?r.name:key==='score'?r.score:key==='roundCount'?r.roundCount:metrics.get(r.name)?.[key];
 const valid=v=>key==='name'?typeof v==='string'&&v.trim().length>0:Number.isFinite(v);
 const factor=direction==='desc'?-1:1;
 return rows.slice().sort((a,b)=>{const av=value(a),bv=value(b),va=valid(av),vb=valid(bv);if(va!==vb)return va?-1:1;if(va&&vb){const d=key==='name'?av.localeCompare(bv,'ko',{numeric:true}):av-bv;if(d)return d*factor;}return (a.rank??Infinity)-(b.rank??Infinity)||a.name.localeCompare(b.name,'ko',{numeric:true});});
}
function renderDashboardKpis(){
 const root=$('overviewKpis');if(!root)return;
 const scores=ranked.map(r=>r.score).filter(Number.isFinite);
 const distance=(ms||[]).filter(r=>Number.isFinite(r.avgDistance)&&r.avgDistance>0).sort((a,b)=>b.avgDistance-a.avgDistance||a.player.localeCompare(b.player,'ko'));
 root.innerHTML=[kpi('조회 참가자',ranked.length+'명',rankPartial?'일부 조회':''),
 kpi('최저 상대타수',scores.length?sign(Math.min(...scores))+'타':'—',scores.length+'명 기준'),
 kpi('평균 상대타수',scores.length?sign(Golf.mean(scores))+'타':'—',''),
 kpi('평균 비거리',distance.length?fmt(Golf.mean(distance.map(r=>r.avgDistance)),1)+'m':'—',distance.length?distance.length+'명 기준':'상세 미수신')].join('');
 const groups=[['언더파',v=>v<0],['이븐',v=>v===0],['+1~4',v=>v>0&&v<5],['+5~9',v=>v>=5&&v<10],['+10~14',v=>v>=10&&v<15],['+15↑',v=>v>=15]].map(([label,fn])=>({label,n:scores.filter(fn).length}));
 const max=Math.max(1,...groups.map(g=>g.n));
 $('scoreHistogram').innerHTML=scores.length?'<div class="monitor-histogram" role="img" aria-label="상대타수 분포 · '+scores.length+'명">'+groups.map((g,i)=>'<div class="hist-column" title="'+esc(g.label)+' · '+g.n+'명"><div class="hist-track"><span>'+g.n+'</span><i class="hist-bar hist-'+i+'" style="height:'+(g.n/max*100)+'%"></i></div><span class="hist-label">'+esc(g.label)+'</span></div>').join('')+'</div><span class="chart-meta">유효 '+scores.length+'명</span>':'<p class="small chart-empty">스코어 자료 없음</p>';
 const top=distance.slice(0,5),peak=top[0]?.avgDistance||1;
 $('distanceLeaders').innerHTML=top.length?'<div class="monitor-bars">'+top.map(r=>'<div class="monitor-bar-row"><span class="monitor-name" title="'+esc(r.player)+'">'+esc(r.player)+'</span><div class="monitor-bar-track"><i style="width:'+(r.avgDistance/peak*100)+'%"></i></div><b>'+fmt(r.avgDistance,1)+'m</b></div>').join('')+'</div><span class="chart-meta">유효 '+distance.length+'명 · 대표 라운드</span>':'<p class="small chart-empty">비거리 자료 없음</p>';
}
function initMonitorTheme(){
 const el=$('themeToggle');if(!el)return;
 let theme='dark';try{if(localStorage.getItem('ted-golf-theme')==='light')theme='light';}catch(e){}
 const apply=()=>{document.documentElement.dataset.theme=theme;el.textContent=theme==='dark'?'라이트 모드':'다크 모드';el.setAttribute('aria-pressed',String(theme==='dark'));};
 apply();el.onclick=()=>{theme=theme==='dark'?'light':'dark';apply();try{localStorage.setItem('ted-golf-theme',theme);}catch(e){}};
}
function renderRank(){
 renderDashboardKpis();
 const useParticipation=participationReady(),option=$('rankSort').querySelector('option[value="roundCount"]');
 if(option){option.hidden=!useParticipation;option.disabled=!useParticipation;}
 if(!useParticipation&&$('rankSort').value==='roundCount'){$('rankSort').value='rank';$('rankDirection').value='asc';}
 const q=$('rankSearch').value.trim().toLocaleLowerCase(),sort=rankColumn($('rankSort').value)[0],asc=$('rankDirection').value!=='desc',direction=asc?'asc':'desc',metricByName=new Map((ms||[]).map(m=>[m.player,m])),rows=sortedRank(ranked.filter(r=>r.name.toLocaleLowerCase().includes(q)),metricByName,sort,direction);
 $('rankCount').textContent=rows.length+' / '+ranked.length+'명';
 $('rankNote').textContent=rankOrigin+(rankPartial?' · 일부 상세 미수신':'');
 const focusKey=document.activeElement?.dataset?.rankKey,table=$('rankRows'),scrollLeft=table.scrollLeft,scrollTop=table.scrollTop;
 const head=rankColumns.filter(c=>c[0]!=='roundCount'||useParticipation).map(([key,label])=>'<th scope="col"'+(sort===key?' aria-sort="'+(asc?'ascending':'descending')+'"':'')+'><button type="button" class="rank-sort-button" data-rank-key="'+key+'" title="'+label+' 기준 정렬">'+label+' <span aria-hidden="true">'+(sort===key?(asc?'▲':'▼'):'↕')+'</span></button></th>').join('');
 table.innerHTML='<table><thead><tr>'+head+'<th scope="col">분석</th></tr></thead><tbody>'+rows.map(r=>{const i=ms&&ds&&rankOrigin.startsWith('골프존')&&ds.kind!=='best'?-1:(ms||[]).findIndex(m=>m.player===r.name);return '<tr data-rank="'+esc(r.rank??'')+'"><td><span class="rankno">'+esc(r.rank??'—')+'</span></td><td class="rankname" title="'+esc(r.name)+'">'+avatarMarkup(r.name,r.avatar)+ '<span>'+esc(r.name)+'</span></td><td class="'+(r.score<0?'good':'')+'">'+sign(r.score)+'</td><td>'+(i>=0&&Number.isFinite(ms[i].avgDistance)?fmt(ms[i].avgDistance,1)+'m':'—')+'</td><td>'+(i>=0?percent(ms[i].fir):'—')+'</td><td>'+(i>=0?percent(ms[i].gir):'—')+'</td><td>'+(i>=0?fmt(ms[i].putts,0):'—')+'</td>'+(useParticipation?'<td>'+participationText(r.roundCount)+'</td>':'')+'<td>'+(i>=0?'<button data-player-index="'+i+'">내 기록</button>':'미확인')+'</td></tr>'}).join('')+'</tbody></table>'+(rows.length?'':'<p>검색 결과 없음</p>');
 for(const b of table.querySelectorAll('[data-rank-key]'))b.onclick=()=>setRankSort(b.dataset.rankKey,true);
 bindAvatars(table);
 for(const b of table.querySelectorAll('[data-player-index]'))b.onclick=()=>{$('player').value=b.dataset.playerIndex;player();renderRivals();updateSelection();switchView('personal')};
 if(focusKey&&rankColumns.some(c=>c[0]===focusKey))table.querySelector('[data-rank-key="'+focusKey+'"]')?.focus({preventScroll:true});
 table.scrollLeft=scrollLeft;table.scrollTop=scrollTop;renderParticipation();renderDistanceEvents();renderTournamentRecords();
}


const snapshotKey='ted-golf-'+currentEventId+'-snapshots-v1';
let snapshotContext=null;
function snapshotState(){
 try{const raw=localStorage.getItem(snapshotKey);if(raw===null)return {enabled:false,history:[],error:''};const x=JSON.parse(raw);if(x?.enabled!==true||!Array.isArray(x.history)||x.history.length>30||!x.history.every(Extras.validSnapshot))throw Error('format');return {enabled:true,history:x.history,error:''};}
 catch(e){return {enabled:false,history:[],error:'저장소 접근 불가 또는 저장 형식 오류'};}
}
function writeSnapshots(history){try{localStorage.setItem(snapshotKey,JSON.stringify({enabled:true,history}));return true}catch(e){return false}}
function snapshotDate(at){return new Date(at).toLocaleString('ko-KR',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false});}
function captureSnapshot(){
 const state=snapshotState();if(!state.enabled||!snapshotContext?.eligible)return;
 const next=Extras.makeSnapshot(snapshotContext.scope,snapshotContext.ranking,ms,awardResults,Date.now());
 if(!next){snapshotContext.eligible=false;snapshotContext.reason='순위와 상세 기록 불일치';return;}
 if(participationReady())next.participationVerified=true;
 const history=Extras.appendSnapshot(state.history,next);
 if(history.length!==state.history.length||history.at(-1)!==state.history.at(-1))if(!writeSnapshots(history))snapshotContext.reason='스냅샷 저장 실패';
}
function setSnapshotContext(result){
 participationMeta=result.participation??null;officialDistanceRanks=result.distanceRanks??null;officialTournamentRecords=result.tournamentRecords??null;
 snapshotContext={eligible:result.snapshotEligible===true,scope:currentEventId+':'+ds.courseKey+':'+ms[0].holes.map(h=>h.par).join(','),ranking:result.ranking,reason:result.snapshotEligible?'':'상세 조회 누락 또는 닉네임 중복·미확인으로 신규 저장 보류'};
 captureSnapshot();renderSnapshots();updateSelection();renderParticipation();renderDistanceEvents();renderTournamentRecords();renderPlayerCard(ms[+$('player').value]||ms[0]);course();
}
function renderSnapshots(){
 const state=snapshotState(),ctx=snapshotContext,verifiedHistory=state.history.map(s=>s.participationVerified===true&&s.rows.every(r=>Number.isSafeInteger(r.roundCount)&&r.roundCount>0)?s:{...s,rows:s.rows.map(({roundCount,...r})=>r)}),history=ctx?verifiedHistory.filter(s=>s.scope===ctx.scope).map(s=>({...s,rows:s.rows.map(r=>({...r,titles:r.titles.filter(t=>['distance','birdie','puttcount','par'].includes(t[0]))}))})):[],last=history.at(-1),prev=history.at(-2),diff=last&&prev?Extras.snapshotChanges(prev,last):null;
 $('snapshotEnable').hidden=state.enabled;$('snapshotEnable').disabled=!ctx?.eligible||!!state.error;
 $('snapshotClear').hidden=!state.enabled&&!state.error;
 $('snapshotStatus').textContent=state.error||(!state.enabled?(!ctx?.eligible?(ctx?.reason||'실제 대회의 유효 조회 후 추적을 시작할 수 있습니다.'):'기록 추적 꺼짐 · 활성화 이후 변경된 관측값만 이 브라우저에 저장합니다.'):!ctx?'현재 실제 대회 비교 불가 · 기존 저장 기록은 유지됩니다.':ctx.reason||('저장 '+history.length+'회 · 최근 기록 '+(last?snapshotDate(last.at):'없음')+' · 동일 기록 반복 조회는 저장하지 않음'));
 const titleLabels=new Map(awardResults.map(a=>[a.id,a.title]));
 const medal=t=>esc(titleLabels.get(t[0])||t[0])+' '+t[1]+'위';
 const news=[];
 if(diff){
  for(const r of diff.joined)news.push('<li><b>'+esc(r.name)+'</b> · 새로 관측된 참가자 · '+r.rank+'위 / '+sign(r.score)+'타</li>');
  for(const r of diff.missing)news.push('<li><b>'+esc(r.name)+'</b> · 이번 관측에서 미확인 (탈퇴 여부 미확인)</li>');
  for(const r of diff.changes){
   const parts=[];
   if(r.scoreDelta)parts.push('대표타수 '+sign(r.oldScore)+' → '+sign(r.score)+' ('+(r.scoreDelta>0?r.scoreDelta+'타 개선':(-r.scoreDelta)+'타 증가·정정 가능')+')');
   if(Number.isFinite(r.roundDelta)&&r.roundDelta!==0)parts.push('누적 참여 '+r.oldRoundCount+' → '+r.roundCount+'회 ('+(r.roundDelta>0?'+'+r.roundDelta+'회 증가':Math.abs(r.roundDelta)+'회 감소·정정 가능')+')');
   if(r.rankDelta)parts.push('순위 '+r.oldRank+' → '+r.rank+' ('+(r.rankDelta>0?'↑ ':'↓ ')+Math.abs(r.rankDelta)+'계단)');
   if(r.added.length)parts.push('새 분석 타이틀 '+r.added.map(medal).join(', '));
   if(r.lost.length)parts.push('분석 타이틀 제외 '+r.lost.map(medal).join(', '));
   if(r.moved.length)parts.push('타이틀 순위 변화 '+r.moved.map(t=>esc(titleLabels.get(t[0])||t[0])+' '+t[1]+'→'+t[2]+'위').join(', '));
   news.push('<li><b>'+esc(r.name)+'</b> · '+parts.join(' / ')+'</li>');
  }
 }
 $('snapshotNews').innerHTML=!state.enabled||!ctx?'':!last?'<p>첫 유효 조회부터 기준 기록을 생성합니다.</p>':!prev?'<p>기준 기록 저장 완료. 이후 변경된 조회 결과와 비교합니다.</p>':'<div class="snapshot-period">'+snapshotDate(prev.at)+' → '+snapshotDate(last.at)+'</div>'+(diff?.rosterChanged?'<p class="small">관측 참가자 구성이 달라졌습니다. 상대 순위 및 타이틀은 표본 변화의 영향을 받을 수 있습니다.</p>':'')+'<p class="small">시상 기준 및 기록 분포 변화로 타이틀이 제외될 수도 있습니다.</p><ul class="snapshot-news">'+(news.join('')||'<li>확인된 변화 없음</li>')+'</ul>';
 const p=ms?.[+$('player').value],timeline=p&&ctx?Extras.playerTimeline(history,ctx.scope,p.player):[];
 $('playerSnapshotPanel').hidden=!state.enabled||!ctx||!p;$('playerHistoryGroup').hidden=$('playerSnapshotPanel').hidden&&$('historyPanel').hidden;
 $('playerSnapshotNote').textContent='동일 표시 닉네임을 기준으로 비교한 저장된 관측값입니다. 실제 라운드 날짜·전체 경기 이력·동일인 여부를 보장하지 않습니다.';
 const showCounts=timeline.length>0&&timeline.every(x=>Number.isSafeInteger(x.row?.roundCount)&&x.row.roundCount>0),knownCounts=timeline.filter(x=>Number.isSafeInteger(x.row?.roundCount)&&x.row.roundCount>0);
 $('playerSnapshotRows').innerHTML=timeline.length?'<table><thead><tr><th>관측 시점</th><th>순위</th><th>대표타수</th>'+(showCounts?'<th>누적 참여</th>':'')+'<th>분석 타이틀</th></tr></thead><tbody>'+timeline.slice().reverse().map(x=>'<tr><td>'+snapshotDate(x.at)+'</td><td>'+(x.row?x.row.rank+'위':'미확인')+'</td><td>'+(x.row?sign(x.row.score):'—')+'</td>'+(showCounts?'<td>'+participationText(x.row.roundCount)+'</td>':'')+'<td>'+(x.row?x.row.titles.length+'개':'—')+'</td></tr>').join('')+'</tbody></table>':'<p>저장된 관측 기록 없음</p>';
 if(!showCounts&&knownCounts.length)$('playerSnapshotRows').innerHTML+='<h4>전체 검증된 참여 기록</h4><table><thead><tr><th>관측 시점</th><th>누적 참여</th></tr></thead><tbody>'+knownCounts.slice().reverse().map(x=>'<tr><td>'+snapshotDate(x.at)+'</td><td>'+participationText(x.row.roundCount)+'</td></tr>').join('')+'</tbody></table>';
 renderSnapshotChart(timeline);
}
function renderSnapshotChart(timeline){
 const points=timeline.filter(x=>x.row);if(points.length<2){$('playerSnapshotChart').innerHTML='';return;}
 const min=Math.min(...points.map(x=>x.row.score)),max=Math.max(...points.map(x=>x.row.score)),span=Math.max(1,max-min),first=timeline[0].at,last=timeline.at(-1).at;
 const xy=x=>[48+(x.at-first)/Math.max(1,last-first)*292,max===min?73:24+(x.row.score-min)/span*98];
 const paths=[];let segment=[];for(const x of timeline){if(!x.row){if(segment.length>1)paths.push(segment);segment=[];continue;}segment.push(xy(x));}if(segment.length>1)paths.push(segment);
 $('playerSnapshotChart').innerHTML='<svg viewBox="0 0 360 155" role="img" aria-label="대표 상대타수 관측 추이"><text x="7" y="28" font-size="11" fill="currentColor">'+sign(min)+'</text><text x="7" y="126" font-size="11" fill="currentColor">'+sign(max)+'</text><path d="M48 24H340M48 122H340" fill="none" stroke="currentColor" opacity=".18"/>'+paths.map(a=>'<polyline points="'+a.map(v=>v.join(',')).join(' ')+'" fill="none" stroke="#39885d" stroke-width="2.5"/>').join('')+points.map(x=>{const [cx,cy]=xy(x);return '<circle cx="'+cx+'" cy="'+cy+'" r="3.5" fill="#39885d"><title>'+snapshotDate(x.at)+' · '+sign(x.row.score)+'</title></circle>';}).join('')+'<text x="48" y="145" font-size="10" fill="currentColor">첫 관측</text><text x="340" y="145" text-anchor="end" font-size="10" fill="currentColor">최근 관측</text></svg>';
}
function initSnapshots(){
 $('snapshotEnable').onclick=()=>{if(!snapshotContext?.eligible)return;if(!writeSnapshots([])){$('snapshotStatus').textContent='브라우저 저장소에 기록할 수 없습니다.';return;}captureSnapshot();renderSnapshots();};
 $('snapshotClear').onclick=()=>{if(!confirm('선택한 대회의 이 브라우저 관측 기록만 삭제하고 추적을 중지할까요?'))return;try{localStorage.removeItem(snapshotKey);renderSnapshots()}catch(e){$('snapshotStatus').textContent='저장 기록 삭제 실패 · 브라우저 저장소 접근 제한'};};
}




const calibrationDrafts=new Map(),calibrationPrefix='ted-shot-calibration-v1:';
function readMapCalibration(key){
 if(!key)return null;
 try{const f=JSON.parse(localStorage.getItem(calibrationPrefix+key));return Extras.validReusableCalibration(f)?f:null;}catch(e){return null;}
}
function saveMapCalibration(key,f){
 if(!key||!Extras.validReusableCalibration(f))return false;
 try{localStorage.setItem(calibrationPrefix+key,JSON.stringify(f));return true;}catch(e){return false;}
}
function renderUncalibratedShotMap(v,r,root){
 const raw=Extras.rawShotPoints(r.shots),url=courseLengths?.find(h=>h.no===v.no)?.mapImage;
 const safe=typeof url==='string'&&/^https:\/\/i\.gzcdn\.net\/images\/cc\/[A-Za-z0-9_/-]+\.(jpg|jpeg|png|webp)$/i.test(url);
 const status=$('holeMapStatus'),label=p=>p.index?String(p.index):'T';
 const pointsSvg=pts=>pts.map((p,i)=>{const prev=pts[i-1];return (prev&&prev.index+1===p.index?'<line x1="'+prev.x+'" y1="'+prev.y+'" x2="'+p.x+'" y2="'+p.y+'" class="map-segment"/>':'')+'<g class="map-point"><circle cx="'+p.x+'" cy="'+p.y+'" r="7" fill="#176b4a" stroke="white" stroke-width="1.5"/><text x="'+p.x+'" y="'+(p.y+3)+'" text-anchor="middle">'+label(p)+'</text></g>';}).join('');
 // Independent raw-coordinate chart; neither map orientation nor distance units assumed.
 let schematic='';
 if(raw.length){
  const xs=raw.map(p=>p.position[0]),ys=raw.map(p=>p.position[1]),xmin=Math.min(...xs),ymin=Math.min(...ys),w=Math.max(...xs)-xmin,h=Math.max(...ys)-ymin,scale=Math.min(295/Math.max(w,1),245/Math.max(h,1));
  const pts=raw.map(p=>({...p,x:175.5+(p.position[0]-xmin-w/2)*scale,y:150+(p.position[1]-ymin-h/2)*scale}));
  schematic='<details open><summary>원본 X/Y 상대 위치 · 지도 미보정</summary><svg viewBox="0 0 351 300" role="img" aria-label="지도와 무관한 원본 좌표 상대 위치" style="display:block;width:100%;max-width:351px;margin:auto;background:#edf2ec;border-radius:8px">'+pointsSvg(pts)+'</svg><p class="small">T = 원본 티 좌표(있을 때) · 숫자 = API 목록 순서. 축 방향·단위 미확인, 실제 지도 방향 및 샷 궤적 아님.</p></details>';
 }
 status.textContent='이 대회는 검증된 홀별 자동 보정값이 없습니다. 원본 좌표 '+raw.length+'개 · '+(safe?'코스 이미지 확인 중':lengthAbort?'코스 이미지 조회 중':'코스 이미지 미확인');
 if(!safe){root.innerHTML=schematic||'<p class="small">보정에 필요한 원본 X/Y 좌표 및 코스 지도를 확인하지 못했습니다.</p>';return;}
 // Manual pairs are tied to the exact response instance and map URL only.
 if(v.manualMap?.result!==r||v.manualMap?.url!==url)v.manualMap={result:r,url,pairs:[]};
 const state=v.manualMap,fit=Extras.fitShotCalibration(state.pairs);
 const tee=v.calibrationTee||'',key=Extras.shotCalibrationKey(mediaSource?.courseId,v.no,url,tee);
 const stored=readMapCalibration(key),draft=key?calibrationDrafts.get(key):null;
 const signature=JSON.stringify(raw.map(p=>p.position)),relative=Extras.fitRelativeCalibration(state.pairs);
 const different=draft&&draft.owner!==v.name&&draft.signature!==signature;
 const verified=different?Extras.verifyRelativeCalibration(draft.fit,state.pairs):null;
 const reusable=stored?Extras.projectReusableCalibration(raw,stored):[];
 const canStage=!!(key&&v.name&&relative.ok&&!draft&&!stored),canSave=!!(key&&verified&&!stored);
 const mapped=fit.ok?raw.map(p=>{const [x,y]=Extras.projectShotCalibration(p.position,fit);return {...p,x,y};}).filter(p=>p.x>=0&&p.x<=351&&p.y>=0&&p.y<=541):[];
 const choices=raw.filter(p=>!state.pairs.some(k=>k.index===p.index));
 const displayPoints=fit.ok?mapped:reusable;
 const markers=state.pairs.map((p,i)=>'<g><circle cx="'+p.map[0]+'" cy="'+p.map[1]+'" r="10" fill="none" stroke="#db7520" stroke-width="2"/><text x="'+p.map[0]+'" y="'+(p.map[1]-12)+'" text-anchor="middle" fill="#7b420d" font-size="11">A'+(i+1)+'</text></g>').join('');
 const msg={need3:'최소 3개 대응점 필요',degenerate:'점 사이 간격 또는 꺾임 부족',residual:'검증점 오차 12px 초과',ambiguous:'좌표 방향을 유일하게 판별할 수 없음',invalid:'유효하지 않은 좌표'};
 root.innerHTML='<div class="shot-map-frame" style="aspect-ratio:351/541"><img class="shot-map-background" src="'+esc(url)+'" alt="확인된 홀 코스 지도" referrerpolicy="no-referrer"><svg viewBox="0 0 351 541" style="pointer-events:none;display:none" aria-hidden="true" hidden>'+pointsSvg(displayPoints)+markers+'</svg></div>'+
 '<div class="controls"><label>실제 사용 티 <select id="shotCalTee"><option value="">미선택</option><option value="black"'+(tee==='black'?' selected':'')+'>블랙</option><option value="white"'+(tee==='white'?' selected':'')+'>화이트</option></select></label></div><p class="small" id="shotCalSaved">'+(stored?'저장된 근사 보정 · 2개 선수 표본 · 최대 오차 '+stored.error.toFixed(1)+'px':draft?'첫 표본 확보 · 같은 홀·티의 다른 선수로 검증 필요':key?'이 홀·티 저장 보정값 없음':'티 선택 및 코스 ID 확인 후 보정값 저장 가능')+'</p>'+
 '<details '+(state.pairs.length?'open':'')+'><summary>수동 좌표 보정 · '+state.pairs.length+'개 대응점</summary><p class="small">실제 위치를 확인한 점만 사용하세요. 첫 두 점으로 변환하고 일직선에 있지 않은 세 번째 점으로 검증합니다. 지도 클릭으로 선택 점의 실제 도달 위치를 지정합니다.</p><label>원본 점 <select id="shotCalPoint" '+(!choices.length?'disabled':'')+'>'+choices.map(p=>'<option value="'+p.index+'">'+label(p)+' · ('+p.position.join(', ')+')</option>').join('')+'</select></label> <button type="button" id="shotCalReset" '+(!state.pairs.length?'disabled':'')+'>대응점 초기화</button><p id="shotCalResult" class="small">'+(fit.ok?'수동 근사 보정 통과 · 검증 오차 '+fit.error.toFixed(1)+'px · 지도 내 '+mapped.length+'/'+raw.length+'점':(msg[fit.reason]||'보정 불가')+(Number.isFinite(fit.error)?' · '+fit.error.toFixed(1)+'px':''))+'</p><p class="small">저장하려면 티(T)와 떨어진 두 도달점을 실제 위치에 대응시키고, 동일 티의 다른 선수 기록에서 검증하세요. 좌표 기준이 확인되지 않으면 지정하지 마세요.</p><div class="controls"><button type="button" id="shotCalStage" '+(!canStage?'disabled':'')+'>첫 표본 등록</button><button type="button" id="shotCalSave" '+(!canSave?'disabled':'')+'>검증 및 저장</button><button type="button" id="shotCalForget" '+(!stored&&!draft?'disabled':'')+'>저장·표본 삭제</button></div><p class="small">'+(different&&relative.ok&&!verified?'두 번째 표본과 일치하지 않음 · 저장 보류':state.note||'보정값만 이 브라우저에 저장합니다. 원본 샷·선수 정보는 저장하지 않습니다.')+'</p></details>'+schematic;
 const im=root.querySelector('img'),svg=root.querySelector('.shot-map-frame svg'),sel=root.querySelector('#shotCalPoint'),reset=root.querySelector('#shotCalReset');
 const stage=root.querySelector('#shotCalStage'),save=root.querySelector('#shotCalSave'),forget=root.querySelector('#shotCalForget');
 stage.disabled=true;save.disabled=true;let ready=false;
 const check=()=>{if(!im.isConnected)return;ready=!!im.naturalWidth&&Math.abs(im.naturalWidth/im.naturalHeight-351/541)<=.035;recordConnection('image',ready?'ok':'error',im.naturalWidth?im.naturalWidth+'×'+im.naturalHeight+(ready?'':' · 비율 불일치'):'이미지 로드 실패');svg.toggleAttribute('hidden',!ready);svg.style.display=ready?'block':'none';sel.disabled=!ready||!choices.length||raw.length<3;stage.disabled=!ready||!canStage;save.disabled=!ready||!canSave;im.style.cursor=sel.disabled?'default':'crosshair';status.textContent=ready?(fit.ok?'수동 근사 보정 · 이 라운드 한정':stored&&reusable.length?'저장된 근사 보정 · 지도 내 '+reusable.length+'/'+raw.length+'점':'코스 이미지 확인 · 원본 좌표 미보정'):'코스 이미지 로드 또는 비율 확인 실패 · 상대 위치만 표시';};
 im.addEventListener('error',check,{once:true});im.addEventListener('load',check,{once:true});if(im.complete)check();
 else sel.disabled=true;
 im.addEventListener('click',e=>{if(!ready||sel.disabled||!sel.closest('details').open)return;const p=choices.find(p=>p.index===Number(sel.value));if(!p)return;const b=im.getBoundingClientRect();if(!b.width||!b.height)return;state.pairs.push({index:p.index,raw:p.position,map:[(e.clientX-b.left)/b.width*351,(e.clientY-b.top)/b.height*541]});renderUncalibratedShotMap(v,r,root);});
 reset.onclick=()=>{state.pairs=[];renderUncalibratedShotMap(v,r,root);};
 root.querySelector('#shotCalTee').onchange=e=>{v.calibrationTee=e.target.value;state.pairs=[];state.note='';renderUncalibratedShotMap(v,r,root);};
 stage.onclick=()=>{if(!ready||!canStage)return;calibrationDrafts.set(key,{fit:relative,owner:v.name,signature});state.note='첫 표본 등록 완료';renderUncalibratedShotMap(v,r,root);};
 save.onclick=()=>{if(!ready||!canSave)return;if(saveMapCalibration(key,verified)){calibrationDrafts.delete(key);state.pairs=[];state.note='두 표본 검증 후 저장 완료';}else state.note='브라우저 저장 실패';renderUncalibratedShotMap(v,r,root);};
 forget.onclick=()=>{if(!key||!confirm('이 코스·홀·티의 보정값과 첫 표본을 삭제할까요?'))return;try{localStorage.removeItem(calibrationPrefix+key);calibrationDrafts.delete(key);state.pairs=[];state.note='삭제 완료';}catch(e){state.note='브라우저 저장소 삭제 실패';}renderUncalibratedShotMap(v,r,root);};
}
// Map coordinates obtained directly from the same shot response. Distinct from manual estimates.
function renderRecordedShotMap(root,g){
 const status=$('holeMapStatus'),point=p=>'<g class="map-point"><circle cx="'+p.x.toFixed(2)+'" cy="'+p.y.toFixed(2)+'" r="7" fill="'+(p.index?'#164eac':'#172832')+'" stroke="white" stroke-width="1.5"/><text x="'+p.x.toFixed(2)+'" y="'+(p.y+3).toFixed(2)+'" text-anchor="middle">'+(p.index||'T')+'</text><title>'+esc(p.index?'샷 '+p.index+' · '+(p.distance??'—')+'m':'실제 티 좌표')+'</title></g>';
 const lines=g.segments.map(({from,to})=>'<line x1="'+from.x+'" y1="'+from.y+'" x2="'+to.x+'" y2="'+to.y+'" class="map-segment"/>').join('');
 const cup='<g><circle cx="'+g.cup.x+'" cy="'+g.cup.y+'" r="10" fill="none" stroke="#e5a32b" stroke-width="2.5"/><title>홀컵</title></g>';
 root.innerHTML='<div class="shot-map-frame"><img class="shot-map-background" src="'+esc(g.image)+'" alt="선택 라운드 원본 홀 지도" referrerpolicy="no-referrer"><svg viewBox="0 0 351 541" role="img" aria-label="원본 지도 좌표 기반 샷 경로" hidden style="display:none">'+lines+cup+g.points.map(point).join('')+'</svg></div><p class="small">T = 실제 티 좌표 · 노란 원 = 홀컵 · 숫자 = 기록 목록 순서</p>';
 const im=root.querySelector('img'),svg=root.querySelector('svg');status.textContent='원본 지도 좌표 · 이미지 확인 중';
 const check=()=>{if(!im.isConnected)return;const ok=im.naturalWidth>0&&Math.abs(im.naturalWidth/im.naturalHeight-232/357)<=.035;
  svg.toggleAttribute('hidden',!ok);svg.style.display=ok?'block':'none';recordConnection('image',ok?'ok':'error',im.naturalWidth?im.naturalWidth+'×'+im.naturalHeight:'이미지 로드 실패');
  status.textContent=ok?'골프존 원본 좌표 적용 · '+g.valid+'/'+g.expected+'개 타격 위치 · 실제 티 및 홀컵':'원본 지도 로드/비율 확인 실패 · 좌표 표시 보류';
 };
 im.addEventListener('load',check,{once:true});im.addEventListener('error',check,{once:true});if(im.complete)check();
}
function renderHoleMap(){
 const v=holeDetailView,r=v?.result,root=$('holeMapBody'),controls=$('holeMapControls');
 const usable=currentEvent.mapCalibration&&r?.status==='ok'&&r.shots.length>0;
 $('holeMapPanel').hidden=!(r?.status==='ok'&&r.shots.length>0);
 if(!currentEvent.mapCalibration&&r?.status==='ok'&&r.shots.length&&mediaSource?.courseId){
  const expected=courseLengths?.find(h=>h.no===v.no)?.mapImage;
  const exact=Extras.recordedShotGeometry(r.shots,mediaSource.courseId,v.no,expected);
  if(exact&&exact.valid){controls.hidden=true;delete root.dataset.renderKey;renderRecordedShotMap(root,exact);return;}
 }

 if(!usable){root.innerHTML='';controls.hidden=true;delete root.dataset.renderKey;
  if(r?.status==='ok'&&!currentEvent.mapCalibration&&r.shots.length)renderUncalibratedShotMap(v,r,root);
  else $('holeMapStatus').textContent='';
  return;}
 const ref=v.mapTee||'black',g=Extras.shotMapGeometry(v.no,r.shots,ref);
 controls.hidden=!g||!g.valid;
 if(!g||!g.valid){
  root.innerHTML='';$('holeMapStatus').textContent='티 또는 도달 좌표 부족·범위 불일치로 샷맵을 표시할 수 없습니다. 샷 목록은 유지합니다.';return;
 }
 $('holeMapTee').value=ref;
 const meta=courseLengths?.find(h=>h.no===v.no),url=meta?.mapImage;
 const safe=typeof url==='string'&&/^https:\/\/i\.gzcdn\.net\/images\/cc\/[A-Za-z0-9_/-]+\.(jpg|jpeg|png|webp)$/i.test(url);
 const showMap=!!safe;
 const stamp=JSON.stringify([v.no,ref,url||null,!!lengthAbort,g]);
 if(root.dataset.renderKey===stamp&&root.firstElementChild)return;
 root.dataset.renderKey=stamp;
 const num=x=>x.toFixed(2),color=p=>['ob','penalty','drop'].includes(Extras.teeGround(p.ground))?'#b6473a':Extras.teeGround(p.ground)==='bunker'?'#ba8937':'#176b4a';
 const lines=g.segments.map(({from,to})=>'<line x1="'+num(from.x)+'" y1="'+num(from.y)+'" x2="'+num(to.x)+'" y2="'+num(to.y)+'" class="map-segment"/>').join('');
 const points=g.points.map(p=>'<g class="map-point"><circle cx="'+num(p.x)+'" cy="'+num(p.y)+'" r="7" fill="'+(p.index?color(p):'#314a3b')+'" stroke="#fff" stroke-width="1.8"/><text x="'+num(p.x)+'" y="'+num(p.y+3)+'" text-anchor="middle">'+(p.index||'T')+'</text><title>'+esc((p.index?'목록 '+p.index+'번':'기준 티')+' · '+(p.ground||'미확인')+(Number.isFinite(p.distance)?' · '+fmt(p.distance,1)+'m':''))+'</title></g>').join('');
 root.innerHTML='<div class="shot-map-frame">'+(showMap?'<img class="shot-map-background" src="'+esc(url)+'" referrerpolicy="no-referrer" alt="골프존 홀 지도">':'')+'<svg viewBox="0 0 351 541" role="img" aria-label="기준 티와 샷 도달 지점의 근사 지도"><defs><pattern id="shotMapGrid" width="35.1" height="35.1" patternUnits="userSpaceOnUse"><path d="M35.1 0H0V35.1" fill="none" stroke="#839a89" stroke-opacity=".25"/></pattern></defs>'+'<rect class="map-fallback-grid" width="351" height="541" fill="url(#shotMapGrid)"'+(showMap?' visibility="hidden"':'')+'/>'+lines+points+'</svg></div><p class="small">T = 기준 티 · 숫자 = API 목록 순서</p>';
 $('holeMapStatus').textContent='근사 투영 '+g.valid+'/'+g.expected+'개 · '+(showMap?'코스 배경 로딩 중':lengthAbort?'코스 배경 자동 조회 중':'코스 이미지 미확인 · 보정 좌표 격자만 표시')+' · 실제 사용 티 미확인';
 const im=root.querySelector('img');if(im){
  const hide=()=>{if(!im.isConnected)return;recordConnection('image','error',im.naturalWidth?'이미지 비율 불일치':'이미지 로드 실패');im.hidden=true;root.querySelector('.map-fallback-grid')?.setAttribute('visibility','visible');$('holeMapStatus').textContent='코스 이미지 로드 또는 비율 확인 실패 · 좌표 격자만 표시';};
  const check=()=>{if(!im.naturalWidth||Math.abs(im.naturalWidth/im.naturalHeight-351/541)>.035)hide();else if(im.isConnected){recordConnection('image','ok',im.naturalWidth+'×'+im.naturalHeight);$('holeMapStatus').textContent='근사 투영 '+g.valid+'/'+g.expected+'개 · 코스 배경 적용 · 실제 사용 티 미확인';}};
  im.addEventListener('error',hide,{once:true});im.addEventListener('load',check,{once:true});if(im.complete)check();
 }
}

let holeVideoAbort=null,holeVideoView=null;
function resetHoleVideos(){
 $('holeNasmoPanel').hidden=true;holeVideoAbort?.abort();holeVideoAbort=null;holeVideoView=null;
 const video=$('holeNasmoVideo');video.pause();video.removeAttribute('src');video.removeAttribute('poster');video.load();video.hidden=true;
 $('holeNasmoRows').innerHTML='';$('holeNasmoStatus').textContent='';$('holeNasmoInfo').textContent='';
}
function renderHoleVideos(){
 const v=holeDetailView,p=ms?.[+$('player').value];
 if(holeVideoView?.owner!==v||holeVideoView?.no!==v?.no||holeVideoView?.source!==mediaSource){
  resetHoleVideos();holeVideoView=v&&p?{owner:v,no:v.no,source:mediaSource,data:null,message:''}:null;
 }
 const hv=holeVideoView,available=!!(v?.result?.status==='ok'&&p&&ds?.kind==='best'&&mediaSource?.available(p.player)&&!excludedShotHole(v.no));
 $('holeNasmoPanel').hidden=!available;
 if(!available||!hv)return;
 const busy=!!(holeVideoAbort||mediaAbort||sampleAbort||schemaAbort||teeView?.busy||approachView?.busy||puttingView?.busy||holeDetailAbort);
 $('holeNasmoLoad').disabled=busy;
 $('holeNasmoStatus').textContent=hv.message||'선택 홀의 공개 나스모 영상만 확인합니다.';
 const d=hv.data;if(!d){$('holeNasmoRows').innerHTML='';return;}
 const rows=Extras.holeVideoCandidates(v.result.shots,d);
 $('holeNasmoRows').innerHTML='<p class="small">등록 '+d.listed+'개 · 조회 '+d.requested+'개 · 상세 수신 '+rows.filter(r=>r.status==='ok').length+'개</p>'+rows.map((r,i)=>'<div class="hole-video-row"><div><b>영상 '+(i+1)+'</b> · '+esc(clubNames[r.club]||'클럽 미확인')+(Number.isFinite(r.carry)?' · 캐리 '+fmt(r.carry,1)+'m':'')+'<div class="small">'+(r.status==='error'?'상세 조회 실패':r.candidate?'거리 유사 후보: 목록 '+r.candidate+'번 (미확정)':'타격 대응 미확인')+'</div></div>'+(r.playable?'<button type="button" data-hole-video="'+i+'"'+(busy?' disabled':'')+'>영상 보기</button>':'')+'</div>').join('');
 for(const b of $('holeNasmoRows').querySelectorAll('[data-hole-video]'))b.onclick=()=>playHoleVideo(rows[Number(b.dataset.holeVideo)]);
}
async function loadHoleVideos(){
 const v=holeVideoView,p=ms?.[+$('player').value],source=mediaSource;
 if(!v||!p||$('holeNasmoLoad').disabled||!source?.available(p.player))return;
 const ctrl=new AbortController();holeVideoAbort=ctrl;v.message='홀별 영상 정보 조회 중…';renderShotPanels();renderMedia();
 const current=()=>holeVideoView===v&&mediaSource===source&&!ctrl.signal.aborted;
 try{const d=await source.holeClips(p.player,v.no,ctrl.signal);if(current()){v.data=d;v.message=d.listed?'동일 홀 영상 · 타격 대응은 미확정':'이 홀에 등록된 나스모 영상 없음';}}
 catch(e){if(current())v.message='홀별 영상 조회 실패';}
 finally{if(current()){holeVideoAbort=null;renderShotPanels();renderMedia();}}
}
async function playHoleVideo(row){
 const v=holeVideoView,p=ms?.[+$('player').value],source=mediaSource;
 if(!v||!p||!row?.playable||$('holeNasmoLoad').disabled)return;
 stopNasmo();const video=$('holeNasmoVideo');video.pause();video.removeAttribute('src');video.removeAttribute('poster');video.load();video.hidden=true;
 const ctrl=new AbortController();holeVideoAbort=ctrl;v.message='영상 준비 중…';renderShotPanels();renderMedia();
 const current=()=>holeVideoView===v&&mediaSource===source&&!ctrl.signal.aborted;
 try{const d=await source.clip(p.player,row.seq,ctrl.signal);if(current()){
  if(d.image)video.poster=d.image;video.src=d.movie;video.hidden=false;
  $('holeNasmoInfo').textContent=d.no+'H · '+(clubNames[d.club]||'클럽 미확인')+(Number.isFinite(d.carry)?' · 캐리 '+fmt(d.carry,1)+'m':'');
  v.message='영상 준비 완료 · 재생 버튼을 눌러 확인하세요.';
 }}catch(e){if(current())v.message='영상 정보 조회 실패';}
 finally{if(current()){holeVideoAbort=null;renderShotPanels();renderMedia();}}
}

let holeDetailView=null,holeDetailAbort=null;
function resetHoleDetail(){
 resetHoleVideos();holeDetailAbort?.abort();holeDetailAbort=null;holeDetailView=null;
 $('holeShotSelect').value='1';
 $('holeShotSummary').innerHTML='';$('holeShotRows').innerHTML='';
 $('holeShotStatus').textContent='';$('holeMapPanel').hidden=true;$('holeMapBody').innerHTML='';
}
function renderHoleDetail(){
 const p=ms?.[+$('player').value],source=teeSource;
 if(holeDetailView?.name!==p?.player||holeDetailView?.source!==source){
  resetHoleDetail();holeDetailView=p?{name:p.player,source,no:1,result:null,message:'',attempted:false}:null;
 }
 const v=holeDetailView;if(!p||!v)return;
 const h=p.holes.find(h=>h.no===v.no);if(!h)return;
 const unsupported=excludedShotHole(h.no),available=ds?.kind==='best'&&source?.available(p.player)&&!unsupported;
 $('holeShotSelect').value=String(h.no);
 $('holeShotSummary').innerHTML='<div class="grid">'+kpi('선택 홀',h.no+'H','Par '+h.par)+kpi('상대타수',sign(h.score),'총 '+(h.par+h.score)+'타')+kpi('퍼트',h.putts+'타')+kpi('비퍼트 산술값',(h.par+h.score-h.putts)+'타','페널티 포함 가능')+'</div>';
 $('holeShotStatus').textContent=v.message||(unsupported?'기존 대회에서 확인된 특수 측정 홀: 스코어카드만 표시합니다.':!available?'이 기록의 실제 샷 조회 정보가 없습니다.':'선택 홀 자동 조회 대기 중…');
 for(const b of $('scorecard').querySelectorAll('[data-shot-hole]'))b.setAttribute('aria-pressed',String(Number(b.dataset.shotHole)===h.no));
 const r=v.result;
 if(!r||r.status!=='ok'){$('holeShotRows').innerHTML='';renderHoleMap();renderHoleVideos();return;}
 const dist=x=>Number.isFinite(x)?fmt(x,1)+'m':'—';
 const rows=r.shots.map((x,i)=>'<tr><td>'+(i+1)+'</td><td>'+dist(x.distance)+'</td><td>'+esc(x.ground||'미확인')+'</td></tr>').join('');
 const strokeCount=h.par+h.score;
 $('holeShotRows').innerHTML='<h3>타격 목록</h3><div class="tablewrap"><table><thead><tr><th>순서</th><th>이동 거리</th><th>도달 지면</th></tr></thead><tbody>'+rows+'</tbody></table></div><p class="small">카드 '+strokeCount+'타 · 목록 '+r.shots.length+'개'+(r.shots.length===strokeCount?'':' · 개수 불일치')+'</p><p class="small">API 목록 순서이며 실제 타순과 다를 수 있습니다. 이동 거리는 캐리와 다릅니다.</p>';
 renderHoleMap();renderHoleVideos();
}
function chooseShotHole(no,scroll=false){
 if(!Number.isInteger(no)||no<1||no>18)return;
 renderHoleDetail();const v=holeDetailView;if(!v)return;
 if(v.no!==no){holeDetailAbort?.abort();holeDetailAbort=null;v.no=no;v.result=null;v.message='';v.attempted=false;v.mapTee='black';resetHoleVideos();}
 renderShotPanels();
 if(scroll)$('holeShotPanel').scrollIntoView({block:'start'});
}
// Request only the visible personal tab's selected hole; never prefetch all holes.
function ensureSelectedHole(){
 if(activeView!=='personal'||$('views').hidden||!holeDetailView||holeDetailView.attempted)return;
 loadSelectedHole();
}
async function loadSelectedHole(){
 const p=ms?.[+$('player').value],source=teeSource,v=holeDetailView;
 if(!p||!v||!source?.available(p.player)||ds?.kind!=='best'||holeDetailAbort||teeView?.busy||approachView?.busy||puttingView?.busy||sampleAbort||holeVideoAbort||excludedShotHole(v.no))return;
 v.attempted=true;resetHoleVideos();const no=v.no,ctrl=new AbortController();holeDetailAbort=ctrl;v.message='선택 홀 조회 중…';v.result=null;renderShotPanels();
 const current=()=>holeDetailView===v&&teeSource===source&&v.no===no&&!ctrl.signal.aborted;
 try{
  const r=await source.loadHole(p.player,no,ctrl.signal);
  if(current()){v.result=r;v.message=r.status==='ok'?'샷 목록 수신 완료':r.status==='empty'?'이 홀에 조회된 샷 목록이 없습니다.':'샷 조회 실패 · '+r.reason;}
 }catch(e){if(current())v.message='샷 조회 실패 · 응답 또는 네트워크 오류';}
 finally{if(current()){holeDetailAbort=null;if(v.result?.status==='ok'&&!courseLengths&&!lengthAbort)loadCourseLengths();renderShotPanels();}}
}

let teeSource=null,teeView=null,teeAbort=null,approachView=null,approachAbort=null,puttingView=null,puttingAbort=null;
const teeLabels={fairway:'페어웨이',green:'그린·홀인',apron:'에이프런',rough:'러프',bunker:'벙커',ob:'OB',penalty:'페널티',drop:'드롭존',unknown:'미확인'};
function resetTee(){resetStrategy();resetHoleDetail();teeAbort?.abort();approachAbort?.abort();puttingAbort?.abort();teeAbort=null;approachAbort=null;puttingAbort=null;teeSource=null;teeView=null;approachView=null;puttingView=null;resetCourseTee();}
function setTeeSource(source){resetTee();teeSource=source;renderShotPanels();renderCourseTee();if(activeView==='course')renderCourseStrategy();}
// Course-wide comparisons are explicitly requested one hole at a time.
// R24: course strategy is separate from the personal-history view.
let strategyView=null,strategyAbort=null,strategyClubAbort=null;const strategyProfiles=new WeakMap();
function stopStrategy(){strategyAbort?.abort();strategyClubAbort?.abort();strategyAbort=null;strategyClubAbort=null;if(strategyView){if(strategyView.shotState==='loading')strategyView.shotState='idle';if(strategyView.clubState==='loading')strategyView.clubState='idle';}}
function resetStrategy(){stopStrategy();strategyView=null;}
function strategyContext(){
 const p=ms?.[+$('player').value];
 if(!p)return null;
 if(!strategyView||strategyView.name!==p.player||strategyView.source!==teeSource||strategyView.media!==mediaSource){
  resetStrategy();strategyView={name:p.player,source:teeSource,media:mediaSource,no:1,shotState:'idle',clubState:'idle',shots:null,clubs:null,terrainKey:null,terrain:null,terrainState:'idle'};
 }
 return {p,v:strategyView};
}
const strategyDistance=x=>Number.isFinite(x)?fmt(x,1)+'m':'—';
function strategyProfile(v){return v.clubs||(v.media?strategyProfiles.get(v.media)?.get(v.name):null)||(sampleView?.name===v.name?sampleView.club:null);}
function renderStrategyClubs(v){
 const profile=strategyProfile(v),groups=profile?.groups?.filter(g=>g.club&&g.n)||[];
 $('strategyClubStatus').textContent=v.clubState==='loading'?'선수별 클럽 캐리 기록 자동 조회 중…':v.clubMessage||(!profile?'클럽 기록 미확인 · 실제 홀 기록과 카드 평균으로 계획합니다.':'캐리 유효 '+profile.carryN+'개 · 클럽 번호 미확인');
 $('strategyClubTable').innerHTML=groups.length?'<details><summary>개인 클럽 캐리 표본 '+profile.carryN+'개</summary><div class="tablewrap"><table><thead><tr><th>유형</th><th>평균</th><th>관측 범위</th><th>표본</th></tr></thead><tbody>'+groups.map(g=>'<tr><td>'+esc(clubNames[g.club])+'</td><td>'+strategyDistance(g.mean)+'</td><td>'+fmt(g.min,0)+'~'+fmt(g.max,0)+'m</td><td>'+g.n+'</td></tr>').join('')+'</tbody></table></div></details>':'';
}
// Read only the verified official yardage image (CORS); failure never produces targets.
const terrainImageCache=new Map();
function strategyTerrain(v,g,shots){
 if(!g)return null;
 const scale=Extras.terrainScale(shots,g);
 if(!scale){v.terrainState='invalid';return null;}
 const key=JSON.stringify([g.image,g.points,g.cup,scale]);
 if(v.terrainKey===key)return v.terrain;
 v.terrainKey=key;v.terrain=null;v.terrainState='loading';
 // Use the verified reference grid before attempting browser-dependent CORS image reads.
 const reference=Extras.referenceTerrain(shots,g,scale);
 if(reference){v.terrain=reference;v.terrainState='reference';return reference;}
 if(!terrainImageCache.has(g.image)){
  const task=new Promise(resolve=>{
   const img=new Image();img.crossOrigin='anonymous';
   img.onload=()=>{try{if(Math.abs(img.naturalWidth/img.naturalHeight-232/357)>.035)return resolve(null);
    const canvas=document.createElement('canvas');canvas.width=232;canvas.height=357;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(img,0,0,232,357);resolve(ctx.getImageData(0,0,232,357).data);
   }catch(e){resolve(null);}};img.onerror=()=>resolve(null);img.src=g.image;
  });terrainImageCache.set(g.image,task);task.then(data=>{if(!data)terrainImageCache.delete(g.image);});
 }
 terrainImageCache.get(g.image).then(data=>{
  if(strategyView!==v||v.terrainKey!==key)return;
  v.terrain=data?Extras.terrainRaster(data,232,357,g,scale,shots):null;
  v.terrainState=v.terrain?'done':'unavailable';
  if(activeView==='course')renderCourseStrategy();
 });
 return null;
}
function renderStrategyMap(v,g,plan,meta){
 const root=$('strategyMap'),status=$('strategyMapStatus'),url=g?.image||meta?.mapImage;
 if(!url){root.innerHTML='';delete root.dataset.key;status.textContent='홀 지도 미수신';return;}
 const key=JSON.stringify([v.no,url,g,plan]);
 if(root.dataset.key===key&&root.firstElementChild)return;
 root.dataset.key=key;
 const pts=g?g.points.map(p=>'<g class="map-point" opacity=".75"><circle cx="'+p.x+'" cy="'+p.y+'" r="5" fill="#2165c3" stroke="#fff" stroke-width="1.3"/><text x="'+p.x+'" y="'+(p.y+3)+'" text-anchor="middle">'+(p.index||'T')+'</text></g>').join(''):'';
 const cup=g?'<g><path d="M'+g.cup.x+' '+g.cup.y+' v-19 l13 5 -13 5" stroke="#15222c" stroke-width="2" fill="#ff7064"/><circle cx="'+g.cup.x+'" cy="'+g.cup.y+'" r="6.5" fill="none" stroke="#fff" stroke-width="2"/></g>':'';
 const plans=plan?.steps?.length?plan.steps.map(s=>{
  const x=s.to.x,y=s.to.y,label=(s.no===1?'티샷':s.no===2?'세컨드':s.no===3?'서드':s.no+'번')+' '+Math.round(s.distance)+'m',lx=x>215?Math.max(3,x-94):Math.min(264,x+14),ly=Math.min(518,Math.max(3,y-11));
  return '<g class="strategy-planned-shot" data-step="'+s.no+'"><line x1="'+s.from.x+'" y1="'+s.from.y+'" x2="'+x+'" y2="'+y+'" stroke="#172331" stroke-width="5.5" stroke-linecap="round"/><line x1="'+s.from.x+'" y1="'+s.from.y+'" x2="'+x+'" y2="'+y+'" stroke="#ffcd53" stroke-width="3.5" stroke-dasharray="7 3" stroke-linecap="round"/><circle cx="'+x+'" cy="'+y+'" r="'+Math.min(s.to.margin,12)/plan.scale+'" fill="#ffcd5330" stroke="#ffcd53" stroke-width="1.5"/><circle class="strategy-target-marker" cx="'+x+'" cy="'+y+'" r="11" fill="#ffae35" stroke="#172331" stroke-width="2.5"/><text x="'+x+'" y="'+(y+4)+'" text-anchor="middle" fill="#14202c" font-size="12" font-weight="800">'+s.no+'</text><g class="strategy-target-label" pointer-events="none"><rect x="'+lx+'" y="'+ly+'" width="83" height="22" rx="5" fill="#172331" stroke="#ffcd53" stroke-width="1.2"/><text x="'+(lx+41.5)+'" y="'+(ly+14.5)+'" text-anchor="middle" fill="#ffdf87" font-size="11" font-weight="800">'+label+'</text></g><title>'+s.no+'번 목표 · '+strategyDistance(s.distance)+' · '+(s.to.kind==='green'?'그린':'페어웨이')+'</title></g>';
 }).join(''):'';
 const putt=plan?.green&&plan.complete&&plan.steps.length?'<line x1="'+plan.steps.at(-1).to.x+'" y1="'+plan.steps.at(-1).to.y+'" x2="'+g.cup.x+'" y2="'+g.cup.y+'" stroke="#fff" stroke-width="2" stroke-dasharray="2 2"/>':'';
 root.innerHTML='<div class="shot-map-frame"><img class="shot-map-background" src="'+esc(url)+'" alt="홀 코스 지도" referrerpolicy="no-referrer">'+(g?'<svg viewBox="0 0 351 541" role="img" aria-label="이전 기록과 번호가 표시된 자동 공략 목표" hidden>'+pts+plans+putt+cup+'</svg>':'')+'</div>';
 const im=root.querySelector('img'),svg=root.querySelector('svg');
 const check=()=>{if(!im.isConnected)return;const ok=im.naturalWidth>0&&Math.abs(im.naturalWidth/im.naturalHeight-232/357)<=.035;if(svg)svg.toggleAttribute('hidden',!ok);
 status.textContent=!im.naturalWidth?'지도 이미지 미수신':g&&!ok?'지도 비율 불일치 · 위치 표시 보류':g?plans?'주황 번호·거리: 추천 착지점 · 파란 점: 실제 기록':'공략 목표 미표시 · 파란 점은 실제 기록':'공식 홀 지도 · 검증된 좌표 미확보';};
 im.addEventListener('load',check,{once:true});im.addEventListener('error',check,{once:true});if(im.complete)check();else status.textContent='지도 확인 중…';
}
function renderStrategySteps(v,plan,h){
 if(!plan||!plan.steps.length){$('strategyLanding').innerHTML='<p class="small">'+esc(v.shotState==='loading'||v.terrainState==='loading'?'지도 지면 분석 중…':plan?.reason|| (v.terrainState==='unavailable'?'지도 지면을 읽을 수 없어 목표 지점 표시 보류':'지도 좌표·거리 검증 부족으로 목표 지점 표시 보류'))+'</p>';return;}
 const shotName=(s)=>s.no===1?(h.par===3?'티샷 · 그린 공략':'티샷'):s.no===2?'세컨드샷':s.no===3?'서드샷':s.no+'번째 샷';
 const targetName=s=>(s.to.kind==='green'?'그린 내부':'페어웨이 내부')+' · 지도 경계 여유 약 '+fmt(s.to.margin,0)+'m';
 $('strategyLanding').innerHTML=plan.steps.map(s=>'<div class="strategy-step" data-plan-step="'+s.no+'"><div class="step-no">'+s.no+'</div><div><strong>'+shotName(s)+'</strong><div>'+esc(targetName(s))+'</div><p class="small">'+(s.club?esc(clubNames[s.club])+' · 평균 '+strategyDistance(s.clubMean)+' · '+s.sample+'개 표본'+(s.sample<3?' (부족)':''):'클럽 미확인')+' · '+esc(s.source)+'</p></div><div><div class="step-distance">'+strategyDistance(s.distance)+'</div><div class="step-remain">홀컵까지 '+strategyDistance(s.remaining)+'</div></div></div>').join('')+
 (plan.complete?'<p class="small">그린 도달 → 홀컵까지 '+strategyDistance(plan.puttReference)+' · 퍼팅 직선거리</p>':'<p class="small">'+esc(plan.reason||'추가 공략 필요')+'</p>')+
 '<p class="small">지도 색상 기반 착지 후보 · 벙커·러프 등 비후보 지면 제외 · 런·실제 탄도·그린 경사 미반영</p>';
}
function renderCourseStrategy(){
 const c=strategyContext();if(!c)return;
 const {p,v}=c,h=p.holes.find(x=>x.no===v.no),peer=holes?.find(x=>x.no===v.no);if(!h)return;
 const meta=courseLengths?.find(x=>x.no===v.no),shots=v.shots?.status==='ok'?v.shots.shots:[],model=Extras.holeStrategy(shots,h.par,ms,v.no);
 const exact=mediaSource?.courseId?Extras.recordedShotGeometry(shots,mediaSource.courseId,v.no,meta?.mapImage):null;
 const profile=strategyProfile(v),driver=profile?.groups?.find(x=>x.club==='DRIVER'&&x.n>=1),distance=driver?.mean??(Number.isFinite(p.avgDistance)&&p.avgDistance>0?p.avgDistance:null);
 const terrain=strategyTerrain(v,exact,shots),plan=Extras.terrainHolePlan(shots,exact,h.par,profile,p.avgDistance,terrain);
 $('strategyPlayer').textContent=p.player;$('strategyHole').value=String(v.no);
 $('strategyHoleMeta').textContent=v.no+'H · Par '+h.par+' · 블랙 '+strategyDistance(meta?.black)+(currentEvent.teeRules?.women==='white'?' · 화이트 '+strategyDistance(meta?.white):' · 레드 '+strategyDistance(meta?.red));
 const rank=peer?1+holes.filter(x=>x.avg>peer.avg).length:null;
 $('strategyKpis').innerHTML=kpi('홀 난이도',rank===null?'—':rank+'위',peer?'평균 '+sign(peer.avg)+'타 · '+peer.n+'명':'')+kpi('내 이전 기록',sign(h.score),'퍼트 '+h.putts+'타')+kpi(driver?'드라이버 캐리':'평균 비거리',strategyDistance(distance),driver?driver.n+'개 표본'+(driver.n<3?' · 부족':''):'클럽 미확인');
 renderStrategyMap(v,exact,plan,meta);renderStrategySteps(v,plan,h);
 const s=model.putting;
 $('strategyGreen').innerHTML='<div class="grid">'+kpi('평균 퍼트',s.mean===null?'—':fmt(s.mean,2)+'타',s.n+'명')+kpi('3퍼트 이상',percent(s.three))+kpi('내 이전 퍼트',h.putts+'타')+'</div><p class="small">참가자 퍼팅 결과이며 그린 물리 경사나 핀별 난이도가 아닙니다. '+(model.green?'이전 그린 도달 후 홀컵 잔여 '+strategyDistance(model.green.remain)+'.':'이전 그린 진입 위치 미확인.')+'</p>'+(exact&&currentEventId==='1354834'?'<p class="small">폴대: 원본 홀컵 좌표 · 1월 대회 표본 2명 18/18홀 동일 확인.</p>':'');
 $('strategyStatus').textContent=v.shotState==='loading'?'선택 홀 기록 조회 중…':v.shotMessage||(!teeSource?.available(p.player)||ds?.kind!=='best'?'원본 홀별 샷 기록 미연결':excludedShotHole(v.no)?'특수 측정 제외 홀 · 스코어카드만 제공':'');
 renderStrategyClubs(v);
 if(activeView==='course'){queueMicrotask(ensureStrategyHole);if(exact&&v.clubState==='idle'&&!profile)queueMicrotask(loadStrategyClubs);}
}
async function ensureStrategyHole(){
 const c=strategyContext();if(!c||activeView!=='course'||$('views').hidden)return;
 const {p,v}=c;if(v.shotState!=='idle'||strategyAbort||ds?.kind!=='best'||!v.source?.available(p.player)||excludedShotHole(v.no))return;
 const ctrl=new AbortController(),no=v.no;strategyAbort=ctrl;v.shotState='loading';renderCourseStrategy();
 const current=()=>strategyView===v&&v.no===no&&!ctrl.signal.aborted;
 try{const r=await v.source.loadHole(p.player,no,ctrl.signal);if(current()){v.shots=r;v.shotState='done';v.shotMessage=r.status==='ok'?'':r.status==='empty'?'이전 샷 없음':'홀 샷 조회 실패 · '+r.reason;}}
 catch(e){if(current()){v.shotState='done';v.shotMessage='홀 샷 조회 실패';}}
 finally{if(current()){strategyAbort=null;renderCourseStrategy();}}
}
async function loadStrategyClubs(){
 const c=strategyContext();if(!c)return;const {p,v}=c;if(activeView!=='course'||ds?.kind!=='best'||!v.media?.available(p.player)||strategyClubAbort||v.clubState!=='idle'||strategyProfile(v))return;
 const ctrl=new AbortController();strategyClubAbort=ctrl;v.clubState='loading';renderCourseStrategy();
 const current=()=>strategyView===v&&!ctrl.signal.aborted;
 try{const data=await v.media.statistics(p.player,(n,total)=>{if(current())$('strategyClubStatus').textContent='클럽 표본 '+n+'/'+total;},ctrl.signal);if(current()){v.clubs=Extras.clubSampleSummary(data);if(!strategyProfiles.has(v.media))strategyProfiles.set(v.media,new Map());strategyProfiles.get(v.media).set(v.name,v.clubs);v.clubMessage='캐리 '+v.clubs.carryN+'개 · 상세 실패 '+v.clubs.failed+'개 · 클럽 번호 미확인';v.clubState='done';}}
 catch(e){if(current()){v.clubState='done';v.clubMessage='클럽 기록 조회 실패';}}
 finally{if(current()){strategyClubAbort=null;renderCourseStrategy();}}
}
function initCourseStrategy(){
 $('strategyHole').replaceChildren(...Array.from({length:18},(_,i)=>new Option((i+1)+'H',String(i+1))));
 $('strategyHole').onchange=()=>{const c=strategyContext();if(!c)return;const {v}=c;strategyAbort?.abort();strategyAbort=null;v.no=Number($('strategyHole').value);v.shots=null;v.shotState='idle';v.shotMessage='';v.terrainKey=null;v.terrain=null;v.terrainState='idle';renderCourseStrategy();};
}

let courseTeeAbort=null,courseTeeCache=new Map(),courseTeeBusy=false;
function resetCourseTee(){courseTeeAbort?.abort();courseTeeAbort=null;courseTeeCache=new Map();courseTeeBusy=false;renderCourseTee();}
function renderCourseTee(){
 const root=document.getElementById('courseTeePanel');if(!root)return;
 const sel=document.getElementById('courseTeeHole'),btn=document.getElementById('courseTeeLoad'),cancel=document.getElementById('courseTeeCancel'),note=document.getElementById('courseTeeStatus'),out=document.getElementById('courseTeeRows');
 const ready=!!teeSource&&Array.isArray(ms)&&ms.length>0&&ds?.kind==='best';
 const eligible=ready?ms[0].holes.filter(h=>h.par>=4&&!excludedShotHole(h.no)):[];
 const old=Number(sel.value);
 if(sel.options.length!==eligible.length||eligible.some((h,i)=>Number(sel.options[i]?.value)!==h.no)){sel.replaceChildren(...eligible.map(h=>new Option(h.no+'H · Par '+h.par,String(h.no))));if(eligible.some(h=>h.no===old))sel.value=String(old);}
 const no=Number(sel.value),data=courseTeeCache.get(no);
 sel.disabled=!ready||courseTeeBusy;btn.disabled=!ready||!eligible.length||courseTeeBusy;cancel.disabled=!courseTeeBusy;
 if(!ready){note.textContent='실제 대표 라운드 연결 후 조회 가능합니다.';out.innerHTML='';return;}
 if(courseTeeBusy){note.textContent='홀별 티샷 수집 중…';return;}
 if(!data){note.textContent='홀을 선택하고 비교 조회를 누르세요. 선수별 첫 샷을 조회합니다.';out.innerHTML='';return;}
 const rows=data.rows.slice().sort((a,b)=>b.distance-a.distance||a.name.localeCompare(b.name,'ko')),n=rows.length,avg=n?rows.reduce((sum,r)=>sum+r.distance,0)/n:null,top=rows[0]?.distance||1,p=ms[+document.getElementById('player').value],own=rows.find(r=>r.name===p?.player),peer=rows.filter(r=>r.name!==p?.player),peerAvg=peer.length?peer.reduce((s,r)=>s+r.distance,0)/peer.length:null;
 note.textContent=no+'H · 유효 '+n+'/'+data.total+'명 · 미수신/무효 '+(data.total-n)+'명'+(data.cancelled?' · 조회 취소(부분 결과)':'')+' · 대표 라운드 첫 샷 이동 거리';
 const meters=v=>Number.isFinite(v)?fmt(v,1)+'m':'—';
 out.innerHTML='<div class="grid">'+kpi('전체 평균',meters(avg))+kpi('최장 티샷',meters(rows[0]?.distance))+kpi('내 티샷',meters(own?.distance),own&&peerAvg!==null?'다른 선수 평균 대비 '+sign(own.distance-peerAvg)+'m':'비교 기록 미확인')+kpi('다른 선수 평균',meters(peerAvg),peer.length+'명')+'</div><div class="tablewrap"><table><thead><tr><th>순위</th><th>선수</th><th>티샷 거리</th><th>거리 비교</th></tr></thead><tbody>'+rows.map(r=>'<tr'+(r.name===p?.player?' style="background:var(--fairway-tint)"':'')+'><td>'+(1+rows.filter(x=>x.distance>r.distance).length)+'위</td><td>'+esc(r.name)+(r.name===p?.player?' (나)':'')+'</td><td>'+meters(r.distance)+'</td><td><div class="tee-track" style="min-width:80px"><i style="width:'+(100*r.distance/top)+'%"></i></div></td></tr>').join('')+'</tbody></table></div>';
}
async function loadCourseTee(){
 const source=teeSource,no=Number(document.getElementById('courseTeeHole').value);if(!source||courseTeeBusy||!ms?.length||!ms[0].holes.some(h=>h.no===no&&h.par>=4&&!excludedShotHole(no)))return;
 const players=ms.map(p=>p.player),ctrl=new AbortController(),rows=[];courseTeeAbort=ctrl;courseTeeBusy=true;renderCourseTee();let next=0,done=0;
 async function worker(){while(next<players.length&&!ctrl.signal.aborted){const name=players[next++];try{if(source.available(name)){const r=await source.loadHole(name,no,ctrl.signal),distance=r?.shots?.[0]?.distance;if(!ctrl.signal.aborted&&r?.status==='ok'&&Number.isFinite(distance)&&distance>=2)rows.push({name,distance});}}catch(e){}if(!ctrl.signal.aborted&&courseTeeAbort===ctrl)document.getElementById('courseTeeStatus').textContent=no+'H 티샷 조회 '+(++done)+'/'+players.length+'명';}}
 try{await Promise.all(Array.from({length:3},worker));}finally{if(courseTeeAbort===ctrl&&teeSource===source){courseTeeCache.set(no,{rows,total:players.length,cancelled:ctrl.signal.aborted});courseTeeAbort=null;courseTeeBusy=false;renderCourseTee();}}
}
document.getElementById('courseTeeHole').addEventListener('change',renderCourseTee);
document.getElementById('courseTeeLoad').addEventListener('click',loadCourseTee);
document.getElementById('courseTeeCancel').addEventListener('click',()=>courseTeeAbort?.abort());

function renderTee(){
 const p=ms?.[+$('player').value];
 if(teeView?.name!==p?.player){teeAbort?.abort();teeAbort=null;teeView=p?{name:p.player,result:null,busy:false,message:''}:null;}
 if(!p)return;
 const distance=Number.isFinite(p.avgDistance)&&p.avgDistance>0?fmt(p.avgDistance,1)+'m':'—',max=teeSource?.maxDistance(p.player);
 $('teeSummary').innerHTML='<div class="grid">'+kpi('API 평균 비거리',distance)+kpi('API 최대 비거리',Number.isFinite(max)?fmt(max,1)+'m':'—')+kpi('API FIR',percent(p.fir))+'</div>';
 const available=ds?.kind==='best'&&teeSource?.available(p.player);
 $('teeLoad').disabled=!available||teeView.busy||!!approachView?.busy;
 $('teeLoad').textContent=teeView.busy?'조회 중…':teeView.result?'티샷 다시 확인':'홀별 티샷 조회';
 $('teeStatus').textContent=teeView.message||(!available?'실제 대표 라운드의 샷 조회 정보가 없어 상세 분석을 제공할 수 없습니다.':'선택 선수만 조회합니다. Par 4·5의 첫 번째 샷 기준이며 실제 사용 클럽은 확인하지 않습니다.');
 const a=teeView.result;if(!a){$('teeDetails').innerHTML='';return;}
 const metric=v=>Number.isFinite(v)?fmt(v,1)+'m':'—',top=Math.max(1,a.max??1);
 $('teeDetails').innerHTML='<p class="small">상세 응답 '+a.received+'/'+a.expected+'홀 · 유효 거리 '+a.distanceN+'홀 · 지면 확인 '+a.groundN+'홀</p><div class="grid">'+[kpi('티샷 평균',metric(a.mean)),kpi('표본 표준편차',metric(a.sd),'거리 일관성'),kpi('최장 / 최단',metric(a.max)+' / '+metric(a.min)),kpi('중앙값',metric(a.median)),kpi('확인 지면 중 페어웨이',percent(a.fwRate),a.fwN+'/'+a.groundN+'홀'),kpi('OB·페널티·드롭',a.risk+'홀','확인 지면 '+a.groundN+'홀 기준')].join('')+'</div><h3>티샷 지면 결과</h3><div class="tee-category-grid">'+a.categories.map(c=>'<div><span>'+teeLabels[c.key]+'</span><b>'+c.count+'홀</b></div>').join('')+'</div><h3>홀별 티샷 거리</h3><div class="tee-bars">'+a.rows.map(r=>'<div class="tee-row"><b>'+r.no+'H</b><div class="tee-track"><i style="width:'+(r.validDistance?Math.min(100,r.distance/top*100):0)+'%"></i></div><span>'+metric(r.validDistance?r.distance:null)+'</span><span>'+teeLabels[r.category]+'</span></div>').join('')+'</div><div class="tablewrap"><table><thead><tr><th>홀</th><th>Par</th><th>첫 샷 거리</th><th>지면</th><th>상대타수</th><th>조회</th></tr></thead><tbody>'+a.rows.map(r=>'<tr><td>'+r.no+'H</td><td>'+r.par+'</td><td>'+metric(r.validDistance?r.distance:null)+'</td><td>'+teeLabels[r.category]+'</td><td>'+sign(r.score)+'</td><td>'+esc(r.status==='error'?r.reason:r.status==='empty'?'기록 없음':r.validDistance?'확인':'거리 미확인')+'</td></tr>').join('')+'</tbody></table></div><h3>티샷 결과별 홀 성적</h3><div class="grid">'+kpi('페어웨이 도달 홀 평균',sign(a.fwScore),a.fwN+'홀')+kpi('그 외 확인 지면 평균',sign(a.otherScore),a.otherN+'홀')+'</div><p class="small">각 집단 2홀 이상일 때만 평균 표시. 홀 난이도 및 클럽 선택을 보정하지 않았으며 인과 관계로 해석할 수 없습니다. API FIR/평균·최대와 상세 표본의 산정 범위는 다를 수 있습니다.</p>';
}
async function loadSelectedTee(){
 const p=ms?.[+$('player').value],source=teeSource;
 if(!p||!source?.available(p.player)||teeView?.busy||approachView?.busy||puttingView?.busy||holeDetailAbort||sampleAbort||holeVideoAbort)return;
 const view=teeView,ctrl=new AbortController();teeAbort=ctrl;view.busy=true;view.message='티샷 상세 조회 중…';renderShotPanels();
 const current=()=>teeView===view&&teeSource===source&&!ctrl.signal.aborted;
 try{
  const data=await source.load(p.player,(n,t)=>{if(current())$('teeStatus').textContent='티샷 조회 '+n+'/'+t+'홀';},ctrl.signal);
  if(current()){view.result=Extras.teeAnalysis(data.rows,data.expected);view.message=view.result.received===data.expected?'상세 응답 수신 완료 · 유효 거리와 지면 표본 수를 확인하세요.':'일부 홀 미수신 · 확인된 데이터만 분석합니다.';}
 }catch(e){if(current())view.message='티샷 조회 실패 · '+(e.message==='샷 조회 정보 없음'?e.message:'네트워크 또는 응답 오류');}
 finally{if(current()){view.busy=false;teeAbort=null;renderShotPanels();}}
}


function renderApproach(){
 const p=ms?.[+$('player').value];
 if(approachView?.name!==p?.player){approachAbort?.abort();approachAbort=null;approachView=p?{name:p.player,result:null,busy:false,message:''}:null;}
 if(!p)return;
 const available=ds?.kind==='best'&&teeSource?.available(p.player);
 $('approachLoad').disabled=!available||approachView.busy||!!teeView?.busy;
 $('approachLoad').textContent=approachView.busy?'조회 중…':approachView.result?'어프로치 다시 확인':'홀별 어프로치 조회';
 const par3=p.holes.filter(h=>h.par===3);
 $('approachSummary').innerHTML='<div class="grid">'+kpi('API GIR',percent(p.gir))+kpi('Par 3 평균 상대타수',sign(Golf.mean(par3.map(h=>h.score))),par3.length+'홀 전체 스코어카드')+kpi('Par 3 파 이하 비율',percent(Golf.pct(par3.filter(h=>h.score<=0).length,par3.length)),par3.length+'홀 전체 스코어카드')+'</div>';
 $('approachStatus').textContent=approachView.message||(!available?'실제 대표 라운드의 샷 조회 정보가 없습니다.':'선택 선수의 티샷 조회 결과를 재사용하고 필요한 홀만 추가 요청합니다.');
 const a=approachView.result;if(!a){$('approachDetails').innerHTML='';return;}
 const rate=v=>percent(v.rate),ratio=v=>v.hits+'/'+v.n,metric=v=>Number.isFinite(v)?fmt(v,1)+'m':'—',outcome=x=>x?.hit===true?'도달':x?.hit===false?'미도달':'미확인';
 const labels={...teeLabels,holeout:'홀인',tee:'티박스'};
 $('approachDetails').innerHTML='<p class="small">샷 목록 '+a.received+'/'+a.expected+'홀 · 후보 '+a.summary.count+'샷 · 결과 확인 '+a.summary.n+'샷 · 거리 미확인 '+a.distanceUnknown+'샷</p><div class="grid">'+kpi('공략 후보 그린·홀인 비율',rate(a.summary),ratio(a.summary)+'샷')+kpi('Par 4·5 두 번째 샷',rate(a.second),ratio(a.second)+'샷')+kpi('Par 3 첫 샷 도달',rate(a.par3Summary),ratio(a.par3Summary)+'홀')+'</div><h3>실제 이동 거리 구간별 결과</h3><div class="approach-bands">'+a.bands.map(b=>'<div class="approach-band"><span>'+b.label+'</span><div class="tee-track"><i style="width:'+(b.rate??0)+'%"></i></div><b>'+rate(b)+'</b><small>'+ratio(b)+'샷</small></div>').join('')+'</div><h3>이전 샷 도달 지면별 결과</h3><div class="tablewrap"><table><thead><tr><th>출발 지면 추정</th><th>후보 샷</th><th>도달/확인</th><th>비율</th></tr></thead><tbody>'+a.lies.map(b=>'<tr><td>'+labels[b.key]+'</td><td>'+b.count+'</td><td>'+ratio(b)+'</td><td>'+rate(b)+'</td></tr>').join('')+'</tbody></table></div><h3>Par 3 티샷 결과</h3><div class="tablewrap"><table><thead><tr><th>홀</th><th>거리</th><th>도달 지면</th><th>그린·홀인</th><th>상대타수</th></tr></thead><tbody>'+a.par3.map(h=>'<tr><td>'+h.no+'H</td><td>'+metric(h.shot?.distance)+'</td><td>'+esc(labels[h.shot?.to]||h.reason||'미확인')+'</td><td>'+outcome(h.shot)+'</td><td>'+sign(h.score)+'</td></tr>').join('')+'</tbody></table></div><h3>홀별 공략 후보 기록</h3><div class="tablewrap approach-table"><table><thead><tr><th>홀</th><th>목록 상태</th><th>후보 샷</th><th>도달/확인</th><th>상대타수</th></tr></thead><tbody>'+a.holeRows.map(h=>'<tr><td>'+h.no+'H</td><td>'+esc(h.status==='ok'?'수신':h.reason||'기록 없음')+'</td><td>'+h.candidates+'</td><td>'+h.hits+'/'+h.known+'</td><td>'+sign(h.score)+'</td></tr>').join('')+'</tbody></table></div><details class="approach-shot-list"><summary>공략 후보 샷 상세 ('+a.shots.length+'건)</summary><div class="tablewrap"><table><thead><tr><th>홀 / 배열 순서</th><th>이전 지면</th><th>거리</th><th>결과 지면</th></tr></thead><tbody>'+a.shots.map(x=>'<tr><td>'+x.no+'H / '+x.index+'</td><td>'+labels[x.from]+'</td><td>'+metric(x.distance)+'</td><td>'+labels[x.to]+'</td></tr>').join('')+'</tbody></table></div></details><p class="small">결과 미확인 '+a.unknown+'개 후보는 비율 분모에서 제외. 이전 지면 미적합 또는 드롭 등은 후보에서 제외합니다. 샷 배열 순서는 실제 타수와 다를 수 있습니다. 이동 거리 구간은 목표 거리나 사용 클럽이 아닙니다.</p>';
}
async function loadSelectedApproach(){
 const p=ms?.[+$('player').value],source=teeSource;
 if(!p||!source?.available(p.player)||approachView?.busy||teeView?.busy||puttingView?.busy||holeDetailAbort||sampleAbort||holeVideoAbort)return;
 const view=approachView,ctrl=new AbortController();approachAbort=ctrl;view.busy=true;view.message='어프로치 상세 조회 중…';renderShotPanels();
 const current=()=>approachView===view&&teeSource===source&&!ctrl.signal.aborted;
 try{const data=await source.loadApproach(p.player,(n,t)=>{if(current())$('approachStatus').textContent='샷 목록 확인 '+n+'/'+t+'홀';},ctrl.signal);
 if(current()){view.result=Extras.approachAnalysis(data.rows,data.expected);view.message=view.result.received===data.expected?'샷 목록 수신 완료 · 결과 확인 표본을 기준으로 해석하세요.':'일부 홀 미수신 · 확인된 목록만 분석합니다.';}}
 catch(e){if(current())view.message='어프로치 조회 실패 · 네트워크 또는 응답 오류';}
 finally{if(current()){view.busy=false;approachAbort=null;renderShotPanels();}}
}


function renderShotPanels(){
 renderTee();renderApproach();renderPutting();renderHoleDetail();renderSampleAnalysis();
 const p=ms?.[+$('player').value],locked=!!(teeView?.busy||approachView?.busy||puttingView?.busy||holeDetailAbort||sampleAbort||holeVideoAbort);
 const enabled=ds?.kind==='best'&&p&&teeSource?.available(p.player)&&!locked;
 for(const id of ['teeLoad','approachLoad','puttingLoad','reportLoad'])$(id).disabled=!enabled;
 renderPersonalReport();
 queueMicrotask(ensureSelectedHole);
}
function renderPutting(){
 const p=ms?.[+$('player').value];
 if(puttingView?.name!==p?.player){puttingAbort?.abort();puttingAbort=null;puttingView=p?{name:p.player,result:null,busy:false,message:''}:null;}
 if(!p)return;
 const a=Extras.puttingSummary(p,ms),v=puttingView;
 const avg=x=>fmt(x,2),signed=x=>x===null?'—':(x>0?'+':'')+fmt(x,1),metric=x=>Number.isFinite(x)?fmt(x,2)+'m':'—';
 $('puttingSummary').innerHTML='<div class="grid">'+[kpi('총 퍼트',a.total+'타'),kpi('홀당 평균',avg(a.avg)+'타'),kpi('1퍼트 홀',a.counts[1]+'홀',percent(a.oneRate)),kpi('3퍼트 이상',a.counts[3]+'홀',percent(a.threeRate)),kpi('타 선수 평균',a.peerMean===null?'—':avg(a.peerMean)+'타',a.peerN+'명'),kpi('평균 대비 퍼트',signed(a.peerDelta),'음수 = 적은 퍼트')].join('')+'</div><h3>퍼트 수 분포</h3><div class="putt-distribution">'+a.counts.map((n,i)=>'<div><span>'+ (i===3?'3+':i)+'퍼트</span><div class="tee-track"><i style="width:'+(100*n/p.holes.length)+'%"></i></div><b>'+n+'홀</b></div>').join('')+'</div><h3>전반·후반 및 Par별 비교</h3><div class="grid">'+kpi('전반',a.front.total+'타','3+ '+a.front.three+'홀')+kpi('후반',a.back.total+'타','3+ '+a.back.three+'홀')+a.groups.map(g=>kpi('Par '+g.par,g.avg===null?'—':avg(g.avg)+'타',g.n+'홀 · 3+ '+g.three+'홀')).join('')+'</div><h3>GIR 추정에 따른 퍼팅</h3>'+(a.proxy?'<div class="grid">'+kpi('GIR 추정 홀',avg(a.gir.avg),a.gir.n+'홀')+kpi('Non-GIR 추정 홀',avg(a.nonGir.avg),a.nonGir.n+'홀')+'</div><p class="small">스코어−퍼트 기반 추정 집계가 API GIR과 ±1%p 이내일 때만 표시. 홀별 적중 일치를 보장하지 않습니다.</p>':'<p class="small">API GIR과 스코어카드 기반 추정값 검증이 불충분하여 비교하지 않습니다.</p>')+'<h3>홀별 퍼트와 다른 참가자 평균</h3><div class="tablewrap putting-table"><table><thead><tr><th>홀</th><th>퍼트</th><th>타 선수 평균</th><th>차이</th><th>상대타수</th></tr></thead><tbody>'+a.holes.map(h=>'<tr'+(h.putts>=3?' class="putt-risk"':'')+'><td>'+h.no+'H</td><td>'+h.putts+'</td><td>'+avg(h.peerAvg)+'</td><td>'+signed(h.delta)+'</td><td>'+sign(h.score)+'</td></tr>').join('')+'</tbody></table></div><h3>퍼트 절감 가상 계산</h3><div class="grid">'+kpi('모든 홀 최대 3퍼트',a.cap3+'타 절감','가상 상대타수 '+sign(p.total-a.cap3))+kpi('모든 홀 최대 2퍼트',a.cap2+'타 절감','가상 상대타수 '+sign(p.total-a.cap2))+'</div><p class="small">다른 타수는 고정한 산술 계산이며 두 시나리오는 합산하지 않습니다. 총 퍼트는 그린 도달 위치와 컨시드 설정에도 영향을 받습니다.</p>';
 const available=ds?.kind==='best'&&teeSource?.available(p.player);
 $('puttingLoad').textContent=v.busy?'조회 중…':v.result?'퍼트 상세 다시 확인':'퍼트 샷 상세 조회';
 $('puttingStatus').textContent=v.message||(!available?'스코어카드 분석은 제공됩니다. 실제 샷 목록은 조회할 수 없습니다.':'선택 선수의 기존 샷 목록을 재사용합니다. 실제 퍼트 수와 일치하는 보수적 표본만 사용합니다.');
 const x=v.result;if(!x){$('puttingDetails').innerHTML='';return;}
 $('puttingDetails').innerHTML='<p class="small">샷 목록 '+x.received+'/'+x.expected+'홀 수신 · 엄격 일치 '+x.accepted+'홀(0퍼트 포함) · 이동 거리 유효 '+x.shots.length+'샷</p><div class="grid">'+kpi('첫 퍼트 후보 평균 이동거리',metric(x.firstMean),x.firstN+'홀')+kpi('첫 후보에서 홀인',x.firstHits+'/'+x.firstN+'홀','엄격 일치 표본')+kpi('확인된 홀인 샷',x.holed+'샷')+'</div><h3>퍼트 이동 거리별 관측 빈도</h3><div class="tablewrap"><table><thead><tr><th>실제 이동 거리</th><th>후보 수</th><th>홀인 수</th></tr></thead><tbody>'+x.bands.map(b=>'<tr><td>'+b.label+'</td><td>'+b.n+'</td><td>'+b.holed+'</td></tr>').join('')+'</tbody></table></div><p class="small">퍼트 시작 시 핀까지의 거리가 확인되지 않아 거리별 성공률은 계산하지 않습니다. 실패 퍼트의 이동 거리와 성공 퍼트의 이동 거리는 직접 비교할 수 없습니다.</p><h3>홀별 샷 목록 대조</h3><div class="tablewrap putting-table"><table><thead><tr><th>홀</th><th>카드 퍼트</th><th>첫 후보 이동</th><th>대조 결과</th></tr></thead><tbody>'+x.holes.map(h=>'<tr><td>'+h.no+'H</td><td>'+h.putts+'</td><td>'+metric(h.first)+'</td><td>'+esc(h.reason)+'</td></tr>').join('')+'</tbody></table></div>';
}
async function loadSelectedPutting(){
 const p=ms?.[+$('player').value],source=teeSource;
 if(!p||!source?.available(p.player)||puttingView?.busy||teeView?.busy||approachView?.busy||holeDetailAbort||sampleAbort||holeVideoAbort)return;
 const v=puttingView,ctrl=new AbortController();puttingAbort=ctrl;v.busy=true;v.message='퍼트 상세 조회 중…';renderShotPanels();
 const current=()=>puttingView===v&&teeSource===source&&!ctrl.signal.aborted;
 try{const data=await source.loadPutting(p.player,(n,t)=>{if(current())$('puttingStatus').textContent='샷 목록 확인 '+n+'/'+t+'홀';},ctrl.signal);
 if(current()){v.result=Extras.puttingShots(data.rows,data.expected);v.message=v.result.received===data.expected?'샷 목록 수신 완료 · 엄격 일치 표본만 표시합니다.':'일부 홀 미수신 · 확인된 목록만 분석합니다.';}}
 catch(e){if(current())v.message='퍼트 조회 실패 · 네트워크 또는 응답 오류';}
 finally{if(current()){v.busy=false;puttingAbort=null;renderShotPanels();}}
}


function renderPersonalReport(){
 const p=ms?.[+$('player').value];if(!p)return;
 const detail=v=>v?.name===p.player?v.result:null;
 const r=Extras.personalReport(p,ms,{tee:detail(teeView),approach:detail(approachView),putting:detail(puttingView)}),t=r.details.tee,a=r.details.approach,u=r.details.putting;
 const signed=(v,d=1)=>Number.isFinite(v)?(v>0?'+':'')+fmt(v,d):'—';
 const value=(v,unit)=>Number.isFinite(v)?fmt(v,1)+unit:'—',delta=(v,unit)=>Number.isFinite(v)?signed(v)+unit:'—';
 const source=ds.kind==='demo'?'DEMO · 가상 데이터':ds.kind==='history'?'제공 이력의 최신 라운드':'BEST · 대표 라운드';
 const compList=list=>list.length?'<ul class="report-list">'+list.map(x=>'<li><b>'+esc(x.label)+'</b> · '+value(x.value,x.unit==='%p'?'%':x.unit)+' / 타 선수 평균 '+value(x.avg,x.unit==='%p'?'%':x.unit)+' · 차이 '+delta(x.delta,x.unit)+' · 백분위 '+fmt(x.percentile,0)+'</li>').join('')+'</ul>':'<p class="small">해당 기준의 확인된 항목 없음</p>';
 const rows=r.losses.map(h=>'<tr><td>'+h.no+'H</td><td>'+sign(h.score)+'</td><td>'+signed(h.avg)+'</td><td>'+signed(h.delta)+'</td><td>'+signed(h.puttDelta)+'</td><td>'+signed(h.nonPuttDelta)+'</td></tr>').join('');
 const block=(title,content)=>'<section class="report-block"><h3>'+title+'</h3>'+content+'</section>';
 const status=(x,description)=>x?esc(description):'상세 미조회';
 const shotInfo='<div class="report-domains">'+[
 ['티샷','평균 비거리 '+value(p.avgDistance>0?p.avgDistance:null,'m')+' · FIR '+percent(p.fir),status(t,t?'수신 '+t.received+'/'+t.expected+'홀 · 유효 거리 '+t.distanceN+'홀 · 거리 표준편차 '+value(t.sd,'m')+' · 확인 지면 '+t.groundN+'홀 중 위험 지면 '+t.risk+'홀':'')],
 ['어프로치','API GIR '+percent(p.gir),status(a,a?'수신 '+a.received+'/'+a.expected+'홀 · 공략 후보 그린/홀인 '+a.summary.hits+'/'+a.summary.n+'샷 · Par 3 첫 샷 '+a.par3Summary.hits+'/'+a.par3Summary.n+'홀':'')],
 ['퍼팅','총 '+r.putt.total+'타 · 3퍼트 이상 '+r.putt.counts[3]+'홀',status(u,u?'수신 '+u.received+'/'+u.expected+'홀 · 엄격 일치 '+u.accepted+'홀 · 첫 퍼트 후보 '+u.firstN+'홀':'')]
 ].map(([n,b,d])=>'<div><b>'+n+'</b><p>'+esc(b)+'</p><small>'+d+'</small></div>').join('')+'</div>';
 const target=r.goal?'다음 목표 TOP '+r.goal.k+' · '+r.goal.need+'타 절감 필요 (공동 순위 포함)':r.rank.current===1?'현재 표본 공동 1위 이내':'현재 표본에서 추가 TOP 목표 없음';
 $('reportBody').innerHTML='<div class="report-heading"><p class="eyebrow small">PERSONAL PERFORMANCE REPORT</p><h2>'+esc(p.player)+'</h2><p class="small">'+esc(ds.eventName)+' · '+esc(p.date||'라운드 날짜 미확인')+' · '+esc(source)+' · 비공식</p></div><div class="grid report-kpis">'+kpi('상대타수',sign(p.total),'총 '+p.strokes+'타')+kpi('표본 순위',r.rank.current+'위',r.rank.n+'명 · 공식 타이브레이크 미반영')+kpi('종합 백분위',fmt(r.rating.overall,1),r.rating.valid+'/4 지표 확인')+kpi('최대 2퍼트 가정',r.putt.cap2+'타 절감','가상 '+sign(r.puttRank.score)+' · '+r.puttRank.rank+'위')+'</div>'+
 block('1. 대회 내 강점과 개선 지표','<div class="report-two"><div><h4>강점</h4>'+compList(r.strengths)+'</div><div><h4>개선 후보</h4>'+compList(r.weaknesses)+'</div></div><p class="small">다른 유효 참가자 2명 이상, 유리한 백분위 ≥60 / 불리한 백분위 ≤40 및 평균 차이 기준. 총 퍼트는 그린 도달 위치에도 영향을 받습니다.</p>')+
 block('2. 영역별 경기력',shotInfo+'<p class="small">상세는 조회된 표본만 표시합니다. 클럽·목표 거리·퍼트 시작 거리·인과 관계는 확인하지 않습니다.</p>')+
 block('3. 평균 대비 타수 차이','<div class="grid">'+kpi('전체 타수 차이',delta(r.delta,'타'))+kpi('퍼트 차이',delta(r.puttDelta,'타'))+kpi('비퍼트 차이',delta(r.nonPuttDelta,'타'))+'</div><p class="small">전체 차이 = 퍼트 차이 + 비퍼트 차이. 본인 제외 동일 홀 평균 대비 산술 분해(양수 = 더 많은 타수). 비퍼트는 페널티를 포함할 수 있으며 티샷·어프로치 손실을 분리한 값이 아닙니다. 모든 홀에 비교 대상이 2명 이상일 때 합계 표시.</p><h4>평균보다 타수가 많은 홀 TOP 5</h4><div class="tablewrap"><table><thead><tr><th>홀</th><th>내 상대타수</th><th>타 선수 평균</th><th>전체 차이</th><th>퍼트 차이</th><th>비퍼트 차이</th></tr></thead><tbody>'+rows+'</tbody></table></div>'+(rows?'':'<p class="small">비교 표본 부족 또는 해당 홀 없음</p>'))+
 block('4. 연습 우선순위 TOP 3',r.priorities.length?'<ol class="report-priorities">'+r.priorities.map(x=>'<li><b>'+esc(x.label)+'</b><small>'+esc(x.reason)+'</small><p>'+esc(x.action)+'</p></li>').join('')+'</ol><p class="small">퍼트 상한 개선 → 큰 스코어 → 비교 취약 지표 순의 규칙 기반 제안입니다. 절감 타수 예측이나 스윙 진단이 아닙니다.</p>':'<p>현재 기준에서 우선 개선 항목을 특정할 수 없습니다. 데이터 부족 또는 확인된 약점 없음.</p>')+
 block('5. 목표 순위와 개선 시나리오','<p><b>'+esc(target)+'</b></p><div class="tablewrap"><table><thead><tr><th>목표</th><th>필요 절감</th></tr></thead><tbody>'+r.rank.goals.map(g=>'<tr><td>TOP '+g.k+'</td><td>'+(g.need===0?'현재 달성':g.reachable?g.need+'타':'이론상 불가')+'</td></tr>').join('')+'</tbody></table></div><p class="small">다른 선수 기록 고정, 동일 타수 공동 순위. 최대 2퍼트 시나리오와 목표 절감 타수를 합산하지 않습니다. 전체 라운드 이력이나 미래 성적 예측이 아닙니다.</p>')+'<p class="small report-end">TED Golf Analytics · v1.0.0-rc.5 · 현재 분석 표본 기준 · 설정 동일성 미검증</p>';
 $('reportStatus').textContent=(puttingView?.busy||teeView?.busy||approachView?.busy)?'샷 상세 조회 진행 중':(!teeSource?.available(p.player)?'스코어카드 기반 리포트 · 상세 샷 조회 불가':(t&&a&&u?'세 영역 상세 결과 반영 · 수신 및 유효 표본 수 확인':'스코어카드 기반 리포트 · 미조회 상세는 별도 표시'));
}
async function loadSelectedReport(){
 const p=ms?.[+$('player').value],source=teeSource;
 if(!p||!source?.available(p.player)||teeView?.busy||approachView?.busy||puttingView?.busy||holeDetailAbort||sampleAbort||holeVideoAbort)return;
 const v=puttingView,t=teeView,a=approachView,ctrl=new AbortController();puttingAbort=ctrl;v.busy=true;renderShotPanels();
 const current=()=>puttingView===v&&teeView===t&&approachView===a&&teeSource===source&&!ctrl.signal.aborted;
 try{
  const data=await source.loadPutting(p.player,(n,total)=>{if(current())$('reportStatus').textContent='통합 샷 조회 '+n+'/'+total+'홀';},ctrl.signal);
  if(current()){
   const eligible=data.rows.filter(h=>h.par>=4).map(({shots,...h})=>({...h,distance:shots[0]?.distance??null,ground:shots[0]?.ground??''}));
   t.result=Extras.teeAnalysis(eligible,eligible.length);a.result=Extras.approachAnalysis(data.rows,data.expected);v.result=Extras.puttingShots(data.rows,data.expected);
   for(const x of [t,a,v])x.message=x.result.received===x.result.expected?'통합 조회 완료 · 유효 표본 수 확인':'일부 홀 미수신 · 확인된 데이터만 분석';
  }
 }catch(e){if(current())v.message='통합 샷 조회 실패 · 기존 결과 유지';}
 finally{if(current()){v.busy=false;puttingAbort=null;renderShotPanels();if(v.message.startsWith('통합 샷 조회 실패'))$('reportStatus').textContent=v.message;}}
}
function printPersonalReport(){
 const p=ms?.[+$('player').value];if(!p||!ds)return;
 if(ds.kind!=='demo'&&!confirm('선수 기록이 포함된 리포트를 인쇄 또는 PDF 저장할 권한을 확인했습니까?'))return;
 renderPersonalReport();
 const root=$('printReport');root.innerHTML=$('reportBody').innerHTML;document.body.classList.add('report-print');
 const cleanup=()=>{document.body.classList.remove('report-print');root.innerHTML='';};
 window.addEventListener('afterprint',cleanup,{once:true});
 try{window.print()}catch(e){cleanup();$('reportStatus').textContent='인쇄 기능을 실행하지 못했습니다.';}
}


let mediaSource=null,mediaView=null,mediaAbort=null,lengthAbort=null,courseLengths=null,lengthMessage='';

let sampleView=null,sampleAbort=null;
function renderFlightSample(v,busy,live){
 const select=$('flightClub'),button=$('flightLoad'),status=$('flightStatus'),result=$('flightResult');
 button.disabled=!live||!v?.media?.available(v.name)||busy;
 const profile=v?.club||(v?.media?strategyProfiles.get(v.media)?.get(v.name):null),f=profile?.flight;
 if(!f){status.textContent=v?.clubMessage||(!live||!v?.media?.available(v.name)?'나스모 조회 정보 없음':'선택 선수의 나스모에서 구질을 조회합니다.');result.innerHTML='';return;}
 const g=f.groups.find(x=>x.club===select.value)||f.groups[0],labels={1:'스트레이트',2:'슬라이스',3:'훅'},colors={1:'#39bfa4',2:'#78a7ff',3:'#ffad55'};
 status.textContent='등록 영상 '+f.listed+'개 · 상세 '+f.received+'/'+f.requested+'개'+(f.failed?' · 실패 '+f.failed+'개':'')+(f.listed>f.requested?' · 최대 36개 조회':'');
 result.innerHTML='<div class="flight-cards">'+g.categories.map(c=>'<div class="flight-card"><span>'+labels[c.code]+'</span><strong data-flight-code="'+c.code+'" data-count="'+c.count+'">'+(c.rate===null?'—':fmt(c.rate,1)+'%')+'</strong><div class="flight-track"><i style="width:'+(c.rate??0)+'%;background:'+colors[c.code]+'"></i></div><small>'+c.count+'개</small></div>').join('')+'</div><p class="small">선택 클럽 '+g.total+'개 · 분류 '+g.known+'개 · 미분류 '+g.unknown+'개'+(g.known<3?' · 표본 부족':'')+'</p><p class="small">비율은 분류된 영상만 기준. 전체 라운드의 모든 샷이 아닙니다. 퍼터 및 클럽 미확인 '+f.unknownClub+'개는 전체 집계 제외.</p>';
}
function resetSampleAnalysis(){
 sampleAbort?.abort();sampleAbort=null;sampleView=null;
 $('clubSampleResult').innerHTML='';$('landingSampleResult').innerHTML='';
 $('clubSampleStatus').textContent='';$('landingSampleStatus').textContent='';$('flightResult').innerHTML='';$('flightStatus').textContent='';$('flightClub').value='DRIVER';
}
function renderSampleAnalysis(){
 const p=ms?.[+$('player').value];
 if(sampleView?.name!==p?.player||sampleView?.media!==mediaSource||sampleView?.shots!==teeSource){
  resetSampleAnalysis();sampleView=p?{name:p.player,media:mediaSource,shots:teeSource,club:null,landing:null,clubMessage:'',landingMessage:''}:null;
 }
 const v=sampleView;if(!v){renderFlightSample(null,false,false);return;}
 const live=ds?.kind==='best',busy=!!(sampleAbort||mediaAbort||schemaAbort||teeView?.busy||approachView?.busy||puttingView?.busy||holeDetailAbort||holeVideoAbort);
 renderFlightSample(v,busy,live);
 $('clubSampleLoad').disabled=!live||!mediaSource?.available(p.player)||busy;
 $('landingSampleLoad').disabled=!live||!teeSource?.available(p.player)||busy;
 $('clubSampleStatus').textContent=v.clubMessage||(!live||!mediaSource?.available(p.player)?'나스모 조회 정보 없음':'대표 라운드의 나스모 영상 표본만 분석합니다.');
 $('landingSampleStatus').textContent=v.landingMessage||(!live||!teeSource?.available(p.player)?'실제 샷 조회 정보 없음':'기존 샷 캐시를 재사용합니다.');
 const c=v.club||(v.media?strategyProfiles.get(v.media)?.get(v.name):null),l=v.landing,metric=x=>Number.isFinite(x)?fmt(x,1)+'m':'—';
 $('clubSampleResult').innerHTML=c?'<p class="small">목록 '+c.listed+'개 · 조회 대상 '+c.requested+'개 · 상세 수신 '+c.received+'개 · 클럽 확인 '+c.known+'개 · 양수 캐리 '+c.carryN+'개 · 실패 '+c.failed+'개</p><div class="tablewrap"><table><thead><tr><th>클럽 종류</th><th>영상 수</th><th>캐리 표본</th><th>평균</th><th>최소</th><th>최대</th><th>표준편차</th></tr></thead><tbody>'+c.groups.map(g=>'<tr><td>'+esc(clubNames[g.club]||'미확인')+'</td><td>'+g.count+'</td><td>'+g.n+'</td><td>'+metric(g.mean)+'</td><td>'+metric(g.min)+'</td><td>'+metric(g.max)+'</td><td>'+metric(g.sd)+'</td></tr>').join('')+'</tbody></table></div><p class="small">캐리 0·누락은 거리 통계에서 제외합니다. 표준편차는 유효 2개 이상일 때 표시합니다. 등록된 영상 표본이며 전체 샷의 클럽 사용 비율이나 실제 타격별 기록이 아닙니다. 최대 36개(홀 순·영상 번호 순)를 조회하며 영상 파일은 자동 재생하지 않습니다.</p>':'';
 const labels={fairway:'페어웨이',green:'그린·홀인',apron:'에이프런',rough:'러프',bunker:'벙커',ob:'OB',penalty:'페널티',drop:'드롭',unknown:'미확인'};
 $('landingSampleResult').innerHTML=l?'<p class="small">샷 목록 '+l.received+'/'+l.expected+'홀 수신 · 조회 가능한 홀 기준</p><div class="tablewrap"><table><thead><tr><th>도달 지면</th><th>전체 건수 / 비율</th><th>첫 기록</th><th>후속 기록</th></tr></thead><tbody>'+l.groups[0].categories.map((g,i)=>'<tr><td>'+labels[g.key]+'</td>'+l.groups.map(x=>{const q=x.categories[i];return '<td>'+q.count+' / '+percent(q.rate)+'</td>';}).join('')+'</tr>').join('')+'</tbody></table></div><p class="small">전체 '+l.groups[0].total+'개 중 비율 분모 '+l.groups[0].n+'개 · 첫 기록 '+l.groups[1].n+'개 · 후속 기록 '+l.groups[2].n+'개. 미확인·드롭은 분모 제외, OB·페널티는 포함합니다. 후속 기록에는 퍼트·복구 샷 등이 포함될 수 있습니다. 구질 및 클럽별 적중률이 아닙니다.</p>':'';
}
async function loadSampleAnalysis(mode){
 const p=ms?.[+$('player').value],v=sampleView,source=mode==='club'?mediaSource:teeSource;
 if(!p||!v||ds?.kind!=='best'||!source?.available(p.player)||sampleAbort||mediaAbort||schemaAbort||teeView?.busy||approachView?.busy||puttingView?.busy||holeDetailAbort||sampleAbort||holeVideoAbort)return;
 const ctrl=new AbortController();sampleAbort=ctrl;
 const key=mode==='club'?'clubMessage':'landingMessage',status=mode==='club'?'clubSampleStatus':'landingSampleStatus';
 v[key]='조회 중…';renderShotPanels();renderMedia();
 const current=()=>sampleView===v&&!ctrl.signal.aborted&&(mode==='club'?mediaSource:teeSource)===source;
 try{
  const progress=(n,total)=>{if(current()){$(status).textContent='조회 '+n+'/'+total;if(mode==='club')$('flightStatus').textContent='조회 '+n+'/'+total;}};
  if(mode==='club'){const d=await source.statistics(p.player,progress,ctrl.signal);if(current()){v.club=Extras.clubSampleSummary(d);if(!strategyProfiles.has(source))strategyProfiles.set(source,new Map());strategyProfiles.get(source).set(v.name,v.club);v[key]=!d.listed?'등록된 영상 없음':d.listed>d.requested?'조회 상한 적용 · 확인된 영상 표본':'상세 수신 결과 및 유효 표본 확인';}}
  else{const d=await source.loadApproach(p.player,progress,ctrl.signal);if(current()){v.landing=Extras.landingSummary(d);v[key]=v.landing.received===v.landing.expected?'샷 목록 수신 완료':'일부 홀 미수신 · 확인된 목록만 집계';}}
 }catch(e){if(current())v[key]='조회 실패 · 응답 또는 연결 상태 확인';}
 finally{if(current()){sampleAbort=null;renderShotPanels();renderMedia();}}
}

const clubNames={DRIVER:'드라이버',WOOD:'우드',UTILITY:'유틸리티',IRON:'아이언',WEDGE:'웨지',PUTTER:'퍼터'};
function avatarMarkup(name,url){
 const safe=typeof url==='string'&&/^https:\/\/i\.gzcdn\.net\/nickimage\/\d{1,2}\/\d{1,20}_N\.jpg$/.test(url);
 return '<span class="player-avatar" aria-hidden="true"><span>'+esc(Array.from(String(name||'?'))[0]||'?')+'</span>'+(safe?'<img src="'+esc(url)+'" alt="" loading="lazy" referrerpolicy="no-referrer">':'')+'</span>';
}
function bindAvatars(root){root.querySelectorAll('.player-avatar img').forEach(img=>{const hide=()=>{img.hidden=true;};img.addEventListener('error',hide,{once:true});if(img.complete&&!img.naturalWidth)hide();});}

let captureAbort=null,captureOwner=null;
function resetCapture(){
 captureAbort?.abort();captureAbort=null;captureOwner=null;
 $('calibrationOutput').value='';$('calibrationDownload').disabled=true;
 $('calibrationStatus').textContent='선택한 대표 라운드의 18홀 원본 좌표를 수집합니다.';
}
function renderCapture(){
 if($('calibrationPanel').hidden)return;
 const p=ms?.[+$('player').value],source=teeSource,media=mediaSource;
 if(!captureOwner||captureOwner.name!==p?.player||captureOwner.source!==source||captureOwner.media!==media){
  resetCapture();captureOwner={name:p?.player,source,media};
 }
 const valid=ds?.kind==='best'&&p&&source?.available(p.player)&&!currentEvent.mapCalibration;
 $('calibrationLoad').disabled=!valid||!!captureAbort;
 $('calibrationCancel').disabled=!captureAbort;
 if(!valid)$('calibrationStatus').textContent='신규 대회의 실제 대표 라운드 샷 데이터가 연결되어야 수집할 수 있습니다.';
}
async function collectCalibration(){
 const p=ms?.[+$('player').value],source=teeSource,media=mediaSource;
 if($('calibrationPanel').hidden||!p||ds?.kind!=='best'||currentEvent.mapCalibration||!source?.available(p.player)||captureAbort)return;
 const owner=captureOwner,ctrl=new AbortController();captureAbort=ctrl;
 $('calibrationOutput').value='';$('calibrationDownload').disabled=true;
 const current=()=>captureOwner===owner&&!ctrl.signal.aborted;
 renderCapture();let shots=[],maps=[],courseStatus='코스 ID 미확인';
 try{
  $('calibrationStatus').textContent='18홀 샷 좌표 수집 중…';
  const data=await source.loadApproach(p.player,(done,total)=>{if(current())$('calibrationStatus').textContent='샷 좌표 '+done+'/'+total+'홀 조회 중…';},ctrl.signal);
  if(!current())return;shots=data.rows;
  if(media?.courseAvailable){
   $('calibrationStatus').textContent='검증된 코스 지도 및 좌표 후보 조회 중…';
   try{maps=await media.course(p.holes.map(h=>h.par),ctrl.signal,true);courseStatus='18홀 코스 제원 확인';}
   catch(e){courseStatus='코스 제원 조회 또는 순서 검증 실패';}
  }
  if(!current())return;
  const result=Extras.calibrationCapture(currentEventId,media,shots,maps,courseStatus);
  $('calibrationOutput').value=JSON.stringify(result,null,2);$('calibrationDownload').disabled=false;
  $('calibrationStatus').textContent='수집 결과 · 샷 좌표 '+result.coverage.shotHoles+'/18홀 · 티 좌표 '+result.coverage.teeHoles+'/18홀 · 지도 '+result.coverage.mapHoles+'/18홀. 자동 보정값은 아직 확정되지 않았습니다.';
 }catch(e){if(current())$('calibrationStatus').textContent='좌표 수집 실패 · 실제 샷 연결 확인 필요';}
 finally{if(current()){captureAbort=null;renderCapture();}}
}
function initCapture(){
 $('calibrationPanel').hidden=new URLSearchParams(location.search).get('tools')!=='1'||currentEvent.mapCalibration;
 $('calibrationLoad').onclick=collectCalibration;
 $('calibrationCancel').onclick=()=>{resetCapture();renderCapture();$('calibrationStatus').textContent='수집 중단';};
 $('calibrationDownload').onclick=()=>{
  const raw=$('calibrationOutput').value;if(!raw)return;
  const u=URL.createObjectURL(new Blob([raw],{type:'application/json'})),a=document.createElement('a');
  a.href=u;a.download='TED-'+currentEventId+'-18H-shot-coordinates.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);
 };
}

let schemaAbort=null,schemaOwner=null;
function resetSchema(){
 schemaAbort?.abort();schemaAbort=null;schemaOwner=null;
 $('schemaOutput').value='';$('schemaCopy').disabled=true;
 $('schemaStatus').textContent='선택 선수와 홀의 API 필드 구조만 확인합니다.';
}
function renderSchema(){
 renderCapture();
 if($('schemaPanel').hidden)return;
 const p=ms?.[+$('player').value],source=teeSource,media=mediaSource;
 if(!schemaOwner||schemaOwner.name!==p?.player||schemaOwner.source!==source||schemaOwner.media!==media){
  resetSchema();schemaOwner={name:p?.player,source,media};
 }
 const valid=ds?.kind==='best'&&p&&(source?.available(p.player)||media?.available(p.player));
 $('schemaLoad').disabled=!valid||!!schemaAbort||!!sampleAbort||!!holeVideoAbort;
 $('schemaHole').disabled=!!schemaAbort;
 if(!valid)$('schemaStatus').textContent='실제 대표 라운드의 샷 또는 나스모 조회 정보가 없습니다.';
}
async function inspectSelectedSchema(){
 const p=ms?.[+$('player').value],source=teeSource,media=mediaSource,no=Number($('schemaHole').value);
 if($('schemaPanel').hidden||ds?.kind!=='best'||!p||schemaAbort||sampleAbort||holeVideoAbort||!Number.isInteger(no)||no<1||no>18||excludedShotHole(no))return;
 if(!source?.available(p.player)&&!media?.available(p.player))return;
 const owner=schemaOwner,ctrl=new AbortController();schemaAbort=ctrl;
 $('schemaOutput').value='';$('schemaCopy').disabled=true;
 const current=()=>schemaOwner===owner&&!ctrl.signal.aborted;
 const safeError=e=>/^(HTTP \d{3}|TIMEOUT|NETWORK\/CORS|JSON 오류|샷 응답 형식 미확인|나스모 목록 형식 미확인|샷 조회 정보 없음|나스모 조회 정보 없음)$/.test(e?.message)?e.message:'응답 조회 또는 구조 오류';
 const result={schemaVersion:1,hole:no,scope:'선택 홀 샷 목록 + 나스모 목록 + 해당 홀 첫 영상 1개',shot:null,nasmoList:null,nasmoDetail:null,status:{}};
 renderSchema();renderSampleAnalysis();$('schemaStatus').textContent='샷 응답 필드 확인 중…';
 try{
  if(source?.available(p.player)){try{result.shot=await source.inspect(p.player,no,ctrl.signal);result.status.shot='수신';}catch(e){result.status.shot=safeError(e);}}else result.status.shot='조회 정보 없음';
  if(!current())return;
  $('schemaStatus').textContent='나스모 응답 필드 확인 중…';
  if(media?.available(p.player)){try{const m=await media.inspect(p.player,no,ctrl.signal);result.nasmoList=m.list;result.nasmoDetail=m.detail;result.status.nasmo=m.detailStatus;}catch(e){result.status.nasmo=safeError(e);}}else result.status.nasmo='조회 정보 없음';
  if(!current())return;
  $('schemaOutput').value=JSON.stringify(result,null,2);
  $('schemaCopy').disabled=false;
  const n=[result.shot,result.nasmoList,result.nasmoDetail].filter(Boolean).length;
  $('schemaStatus').textContent='필드 구조 '+n+'/3종 수신 · 구질 후보 표시(candidate)는 이름 기반이며 의미·단위 미검증입니다.';
 }finally{if(current()){schemaAbort=null;renderSchema();renderSampleAnalysis();}}
}
function initSchema(){
 $('schemaPanel').hidden=new URLSearchParams(location.search).get('tools')!=='1';
 $('schemaLoad').onclick=inspectSelectedSchema;
 $('schemaHole').onchange=()=>{resetSchema();renderSchema();};
 $('schemaCopy').onclick=async()=>{const el=$('schemaOutput');try{await navigator.clipboard.writeText(el.value);$('schemaStatus').textContent='필드 구조 복사 완료 · 실제 값은 포함하지 않습니다.';}catch(e){el.focus();el.select();$('schemaStatus').textContent='선택된 내용을 Ctrl+C로 복사하세요.';}};
}

function stopNasmo(){
 mediaAbort?.abort();mediaAbort=null;
 if(mediaView)mediaView.busy=false;
 const v=$('nasmoVideo');v.pause();v.removeAttribute('src');v.removeAttribute('poster');v.load();v.hidden=true;
 $('nasmoClipInfo').textContent='';
}
function resetMedia(){resetCapture();resetHoleVideos();resetSampleAnalysis();resetSchema();stopNasmo();lengthAbort?.abort();lengthAbort=null;mediaSource=null;mediaView=null;courseLengths=null;lengthMessage='';}
function setMediaSource(source){resetMedia();mediaSource=source;renderMedia();renderCourseLengths();if(activeView==='course'){loadCourseLengths();renderCourseStrategy();}}
function renderMedia(){
 renderSchema();
 const p=ms?.[+$('player').value];
 if(mediaView?.name!==p?.player){stopNasmo();mediaView=p?{name:p.player,clips:null,busy:false,message:'',seq:null}:null;}
 if(!p||!mediaView)return;
 $('personalAvatar').innerHTML=avatarMarkup(p.player,mediaSource?.avatar(p.player));bindAvatars($('personalAvatar'));
 const available=ds?.kind==='best'&&mediaSource?.available(p.player);
 const view=mediaView;
 $('nasmoLoad').disabled=!available||view.busy||!!sampleAbort||!!holeVideoAbort;
 $('nasmoLoad').textContent=view.busy?'조회 중…':view.clips?'영상 목록 다시 확인':'나스모 영상 목록 조회';
 $('nasmoStatus').textContent=view.message||(!available?'이 기록은 실제 나스모 조회 정보가 없습니다.':'선택 선수의 대표 라운드에 공개된 영상만 조회합니다.');
 $('nasmoClips').hidden=!view.clips?.length;
 $('nasmoClips').innerHTML=(view.clips||[]).map((c,i)=>'<button type="button" data-clip-index="'+i+'" aria-pressed="'+(c.seq===view.seq)+'"'+(view.busy||sampleAbort||holeVideoAbort?' disabled':'')+'>'+c.no+'H · 영상 '+(i+1)+'</button>').join('');
 for(const b of $('nasmoClips').querySelectorAll('[data-clip-index]'))b.onclick=()=>loadNasmoClip(view.clips[Number(b.dataset.clipIndex)]);
 renderSampleAnalysis();renderHoleVideos();
}
async function loadNasmoList(){
 const p=ms?.[+$('player').value],source=mediaSource,v=mediaView;if(!p||!source?.available(p.player)||!v||v.busy||sampleAbort||holeVideoAbort)return;
 stopNasmo();const ctrl=new AbortController();mediaAbort=ctrl;v.busy=true;v.seq=null;v.message='영상 목록 조회 중…';renderMedia();
 const current=()=>mediaView===v&&mediaSource===source&&!ctrl.signal.aborted;
 try{const clips=await source.list(p.player,ctrl.signal);if(current()){v.clips=clips;v.message=v.clips.length?'영상 '+v.clips.length+'개 · 재생할 영상을 선택하세요.':'공개된 나스모 영상이 없습니다.';}}
 catch(e){if(current())v.message='영상 목록 조회 실패 · '+e.message;}
 finally{if(current()){v.busy=false;mediaAbort=null;renderMedia();}}
}
async function loadNasmoClip(item){
 const p=ms?.[+$('player').value],source=mediaSource,v=mediaView;if(!item||!p||!source?.available(p.player)||!v||v.busy||sampleAbort||holeVideoAbort)return;
 $('holeNasmoVideo').pause();stopNasmo();const ctrl=new AbortController();mediaAbort=ctrl;v.busy=true;v.seq=item.seq;v.message='영상 정보 조회 중…';renderMedia();
 const current=()=>mediaView===v&&mediaSource===source&&!ctrl.signal.aborted;
 try{const d=await source.clip(p.player,item.seq,ctrl.signal);if(current()){
 const video=$('nasmoVideo');if(d.image)video.poster=d.image;video.src=d.movie;video.hidden=false;
 $('nasmoClipInfo').textContent=d.no+'H · '+(clubNames[d.club]||'클럽 미확인')+(d.carry!==null?' · API 캐리 '+fmt(d.carry,1)+'m':'');
 v.message='영상 준비 완료 · 재생 버튼을 눌러 확인하세요.';
 }}
 catch(e){if(current())v.message='영상 정보 조회 실패 · '+e.message;}
 finally{if(current()){v.busy=false;mediaAbort=null;renderMedia();}}
}
function lengthCell(no,key){const x=courseLengths?.find(h=>h.no===no)?.[key];return Number.isFinite(x)?fmt(x,Number.isInteger(x)?0:1)+'m':'—';}
function renderCourseLengths(){
 const available=ds?.kind==='best'&&mediaSource?.courseAvailable===true;
 $('courseLengthLoad').disabled=!available||!!lengthAbort;
 $('courseLengthStatus').textContent=lengthMessage||(!available?'선택 대회 코스 ID 또는 전장 연결 정보 미확인':'코스 분석에서 골프존 코스 정보를 조회합니다.');
 if(!courseLengths){$('courseLengthTotals').innerHTML='';return;}
 const sum=(a,key)=>a.every(h=>Number.isFinite(h[key]))?a.reduce((s,h)=>s+h[key],0):null;
 $('courseLengthTotals').innerHTML='<div class="grid">'+[[(mediaSource?.courseOrder?.[0]||'전반')+' 9홀',courseLengths.slice(0,9)],[(mediaSource?.courseOrder?.[1]||'후반')+' 9홀',courseLengths.slice(9)],['18홀 전체',courseLengths]].map(([label,a])=>{const otherKey=currentEvent.teeRules?.women==='white'?'white':'red',black=sum(a,'black'),other=sum(a,otherKey);return kpi(label,Number.isFinite(black)?fmt(black,Number.isInteger(black)?0:1)+'m':'—','블랙 · '+(otherKey==='white'?'화이트 ':'레드 ')+(Number.isFinite(other)?fmt(other,Number.isInteger(other)?0:1)+'m':'—'));}).join('')+'</div>';
}
async function loadCourseLengths(){
 if(!mediaSource?.courseAvailable||ds?.kind!=='best'||lengthAbort||courseLengths||!ms?.length)return;
 const src=mediaSource,ctrl=new AbortController();lengthAbort=ctrl;lengthMessage='코스 길이 조회 중…';renderCourseLengths();
 try{const pars=ms[0].holes.map(h=>h.par);if(ms.some(p=>p.holes.some((h,i)=>h.par!==pars[i])))throw Error('참가자 코스 Par 배열 불일치');
 const rows=await src.course(pars,ctrl.signal);if(src!==mediaSource||ctrl.signal.aborted)return;courseLengths=rows;const maps=rows.filter(h=>h.mapImage).length;recordConnection('mapping',maps===18?'ok':'error','검증된 전·후반 순서 · 지도 URL '+maps+'/18홀');
 const key=currentEvent.teeRules?.women==='white'?'white':'red',n=rows.filter(h=>h.black!==null&&h[key]!==null).length;lengthMessage='골프존 코스 제원 · 블랙/'+(key==='white'?'화이트':'레드')+' 모두 확인 '+n+'/18홀 · 미수신 전장 미표시';course();
 }catch(e){if(src===mediaSource&&!ctrl.signal.aborted){lengthMessage='코스 길이 조회 실패 · '+e.message;recordConnection('mapping','error',connectionReason(e));}}
 finally{if(src===mediaSource&&!ctrl.signal.aborted){lengthAbort=null;renderCourseLengths();renderHoleMap();if(activeView==='course')renderCourseStrategy();refreshAudit();}}
}

function updateSelection(){
 const p=ms?.[+$('player').value];
 $('selectionHint').textContent=p? sign(p.total)+'타 · '+(p.date||'날짜 미확인'):'';
 if(!p){$('personalQuickName').textContent='선택 선수';$('personalQuickDate').textContent='';$('personalQuick').innerHTML='';return;}
 $('personalQuickName').textContent=p.player;$('personalQuickDate').textContent=(p.date||'날짜 미확인')+' · '+(ds.kind==='demo'?'가상 라운드':ds.kind==='best'?'대표 라운드':'제공 이력의 최신 라운드');
 const rank=1+ms.filter(m=>m.total<p.total).length;
 $('personalQuick').innerHTML=[kpi('상대타수',sign(p.total),'총 '+p.strokes+'타'),kpi('표본 스코어 순위',rank+'위',ms.length+'명 기준'),kpi('평균 비거리',Number.isFinite(p.avgDistance)&&p.avgDistance>0?fmt(p.avgDistance,1)+'m':'—'),kpi('총 퍼트',fmt(p.putts,0)+'타'),...(ds.kind==='best'&&participationReady()?[kpi('대회 참여',participationText(ranked.find(r=>r.name===p.player)?.roundCount),'전체 검증 완료 · 스트로크 순위 API')]:[])].join('');renderSnapshots();renderShotPanels();renderMedia();renderCourseLengths();renderDistanceEvents();if(activeView==='course')renderCourseStrategy();
}
function dashboardData(){for(const id of ['toolbar','selectionBar','viewNav','views'])$(id).hidden=false;$('mode').dataset.kind=ds.kind;$('status').dataset.state='success';$('rankSearch').value='';showRank(ms.map(m=>({name:m.player,rank:m.officialRank??1+ms.filter(x=>x.total<m.total).length,score:m.total})).sort((a,b)=>a.rank-b.rank),ds.kind==='demo'?'가상 데이터 · 공식 순위 아님':ds.kind==='history'?'제공 이력의 최신 라운드 · 표본 순위':'분석 가능 대표 라운드 · 공식 순위가 없으면 표본 순위');updateSelection();switchView(activeView,false);}
function startLive(){restorePanel();$('dataInfoButton').textContent='데이터 안내';$('seasonEntry').textContent='시즌 비교';participationMeta=null;officialDistanceRanks=null;officialTournamentRecords=null;renderDistanceEvents();renderTournamentRecords();savePreference();resetMedia();resetTee();snapshotContext=null;ms=null;ds=null;holes=null;ranked=[];for(const id of ['rankPanel','toolbar','selectionBar','viewNav','views'])$(id).hidden=true;$('scope').textContent='';$('mode').textContent='조회 중';$('mode').dataset.kind='none';$('status').dataset.state='';$('rankSearch').value='';}
function rankReceived(rows,meta){participationMeta=meta.participation??null;officialDistanceRanks=meta.distanceRanks??null;officialTournamentRecords=meta.tournamentRecords??null;$('mode').textContent='LIVE · 순위 수신';$('mode').dataset.kind='rank';$('scope').textContent=`${meta.eventName} · 첫 코스 · 공식 요약 ${meta.joinCount??'미확인'}명` ;showRank(rows,'골프존 순위 API · '+new Date().toLocaleTimeString('ko-KR'),true);}
function initDashboard(){initCourseStrategy();initMonitorTheme();initPanelControls();initSeason();for(const b of document.querySelectorAll('[data-jump-panel]'))b.onclick=()=>{const target=$(b.dataset.jumpPanel);if(target){if(target.tagName==='DETAILS')target.open=true;target.scrollIntoView({block:'start',behavior:'instant'});}};$('holeNasmoLoad').onclick=loadHoleVideos;$('holeNasmoVideo').addEventListener('play',()=>$('nasmoVideo').pause());$('nasmoVideo').addEventListener('play',()=>$('holeNasmoVideo').pause());$('holeNasmoVideo').addEventListener('error',()=>{if(!$('holeNasmoVideo').hidden&&holeVideoView)$('holeNasmoStatus').textContent='영상 재생 실패 · 원본 영상 접근 확인 필요';});$('clubSampleLoad').onclick=()=>loadSampleAnalysis('club');$('flightLoad').onclick=()=>loadSampleAnalysis('club');$('flightClub').onchange=()=>renderSampleAnalysis();$('landingSampleLoad').onclick=()=>loadSampleAnalysis('landing');$('holeMapTee').onchange=()=>{if(holeDetailView){holeDetailView.mapTee=$('holeMapTee').value;renderHoleMap();}};$('holeShotSelect').onchange=()=>chooseShotHole(Number($('holeShotSelect').value));$('scorecard').addEventListener('click',e=>{const b=e.target.closest('[data-shot-hole]');if(b)chooseShotHole(Number(b.dataset.shotHole),true);});initSchema();initCapture();initSnapshots();$('nasmoLoad').onclick=loadNasmoList;$('courseLengthLoad').onclick=()=>{courseLengths=null;course();loadCourseLengths()};$('nasmoVideo').addEventListener('error',()=>{if(!$('nasmoVideo').hidden&&mediaView){mediaView.message='영상 재생 실패 · 원본 영상 접근 또는 형식 확인 필요';$('nasmoStatus').textContent=mediaView.message;}});$('teeLoad').onclick=loadSelectedTee;$('approachLoad').onclick=loadSelectedApproach;$('puttingLoad').onclick=loadSelectedPutting;$('reportLoad').onclick=loadSelectedReport;$('reportPrint').onclick=printPersonalReport;for(const b of document.querySelectorAll('[data-view]'))b.onclick=()=>switchView(b.dataset.view);$('rankSearch').oninput=renderRank;$('rankSort').onchange=()=>setRankSort($('rankSort').value);$('rankDirection').onchange=renderRank;$('rankReset').onclick=()=>setRankSort('rank');$('player').addEventListener('change',()=>{updateSelection();savePreference()});$('rival').addEventListener('change',savePreference);$('mode').dataset.kind='none';}



// R15: panel focus without copying content or losing interactive state.
let focusedPanel=null,focusButton=null;
function restorePanel(){if(!focusedPanel)return;focusedPanel.classList.remove('panel-maximized');focusButton.textContent='⛶';focusButton.setAttribute('aria-label','패널 확대');focusButton.setAttribute('aria-pressed','false');focusedPanel=null;focusButton=null;}
function initPanelControls(){
 for(const id of ['rankMain','awardsPanel','radarPanel','roundMetricPanel','scorecardPanel','rivalPanel','coursePanel','holeRankPanel','heatPanel','scoreDistributionPanel','officialRecordsPanel','officialDistancePanel','seasonSummaryPanel','seasonPlayerPanel']){
  const panel=$(id);if(!panel)continue;const b=document.createElement('button');b.type='button';b.className='panel-expand';b.textContent='⛶';b.setAttribute('aria-label','패널 확대');b.setAttribute('aria-pressed','false');
  b.onclick=e=>{e.preventDefault();e.stopPropagation();if(focusedPanel===panel){restorePanel();return;}restorePanel();if(panel.tagName==='DETAILS')panel.open=true;focusedPanel=panel;focusButton=b;panel.classList.add('panel-maximized');b.textContent='×';b.setAttribute('aria-label','패널 원래 크기');b.setAttribute('aria-pressed','true');};
  panel.append(b);
 }
 document.addEventListener('keydown',e=>{if(e.key==='Escape')restorePanel()});
 $('dataInfoButton').onclick=()=>switchView(!ms?.length&&activeView==='info'?'overview':'info');$('seasonEntry').onclick=()=>switchView(!ms?.length&&activeView==='season'?'overview':'season');
}

// R16: data is transient, separate from the active tournament and its snapshots.
let seasonData=null,seasonGeneration=0,seasonPlayerGeneration=0;
function initSeason(){
 $('seasonLoad').onclick=loadSeason;
 $('seasonPlayer').onchange=renderSeasonPlayer;
}
async function loadSeason(){
 const generation=++seasonGeneration;seasonPlayerGeneration++;seasonData=null;
 $('seasonLoad').disabled=true;$('seasonPlayer').disabled=true;
 $('seasonPlayer').replaceChildren(new Option('조회 중',''));
 $('seasonSummary').replaceChildren();$('seasonPlayerRows').replaceChildren();clearSeasonTrends();
 $('seasonStatus').textContent='월별 대회 순위 조회 중…';$('seasonPlayerStatus').textContent='선수 선택 대기';
 try{
  const data=await loadSeasonComparison();if(generation!==seasonGeneration)return;seasonData=data;
  const good=data.months.filter(m=>!m.error);
  $('seasonStatus').textContent='등록 '+data.months.length+'개 · 조회 '+good.length+'개'+(data.months.length>good.length?' · 실패 '+(data.months.length-good.length)+'개':'')+' · '+new Date().toLocaleTimeString('ko-KR');
  $('seasonSummary').innerHTML=data.months.map(m=>'<article class="season-month"><h3>'+esc(m.label)+'</h3>'+(m.error?'<p class="small">조회 실패 · 재시도 가능</p>':'<div class="grid">'+kpi('조회 참가자',m.observed+'명',m.complete?'전체 페이지 확인':'전체성 미확인')+kpi('유효 스코어',m.valid+'명')+kpi('평균 상대타수',sign(m.average))+kpi('표본 최고',sign(m.best))+'</div><p class="small season-leaders">'+(m.leaders.length?'최저타수: '+esc(m.leaders.slice(0,3).join(' · '))+(m.leaders.length>3?' 외 '+(m.leaders.length-3)+'명':''):'완료된 기록 없음')+'</p>')+'</article>').join('');
  const select=$('seasonPlayer');select.replaceChildren(new Option('선수 선택',''),...data.options.map(o=>new Option(o.label+' · '+o.count+'개월',String(o.index))));
  select.disabled=!data.options.length;
  $('seasonPlayerStatus').textContent=data.options.length?'선수를 선택하면 해당 월 스코어카드만 조회합니다.':data.months.some(m=>m.error||!m.complete)?'일부 또는 전체 조회 실패 · 선수 기록 미확인':'비교할 선수 기록 없음';
  // Preselect current player only if the display name uniquely matches.
  const name=ds?.kind==='best'?ms?.[+$('player').value]?.player:null;
  const candidates=data.options.filter(o=>o.name===name);if(candidates.length===1){select.value=String(candidates[0].index);renderSeasonPlayer();}
 }catch(e){$('seasonStatus').textContent='시즌 조회 실패 · 다시 시도해 주세요.';}
 finally{if(generation===seasonGeneration)$('seasonLoad').disabled=false;}
}
async function renderSeasonPlayer(){
 const generation=++seasonPlayerGeneration,data=seasonData,selection=$('seasonPlayer').value;
 $('seasonPlayerRows').replaceChildren();clearSeasonTrends();
 if(!data||selection===''){$('seasonPlayerStatus').textContent='선수를 선택해 주세요.';return;}
 $('seasonPlayerStatus').textContent='선택 선수 월별 카드 조회 중…';
 try{
  const rows=await data.player(Number(selection));if(generation!==seasonPlayerGeneration||data!==seasonData)return;
  const state={card:'카드 확인',rank:'순위만 확인',absent:'미참여/기록 없음',unknown:'미확인',error:'조회 실패'};
  const defs=[['rank','공식 순위','위',false,0],['score','상대타수','타',false,0],['distance','평균 비거리','m',true,1],['fir','FIR','%p',true,1],['gir','GIR','%p',true,1],['putts','총 퍼트','타',false,0],['birdies','버디 이하','홀',true,0],['parSave','파 이하 비율','%p',true,1],['three','3퍼트 이상','%p',false,1]];
  const value=(r,key,d)=>{const x=r[key];if(!Number.isFinite(x))return '—';return (key==='score'?sign(x):fmt(x,d))+(['fir','gir','parSave','three'].includes(key)?'%':key==='distance'?'m':key==='rank'?'위':key==='birdies'?'홀':'타');};
  const delta=(key,unit,up,d)=>{const a=rows.at(-2)?.[key],b=rows.at(-1)?.[key];if(!Number.isFinite(a)||!Number.isFinite(b))return '—';const v=b-a;return '<span class="season-delta'+((up?v<0:v>0)?' negative':'')+'">'+(v>0?'+':'')+fmt(v,d)+unit+'</span>';};
  $('seasonPlayerRows').innerHTML='<table><thead><tr><th>항목</th>'+rows.map(r=>'<th>'+esc(r.label)+'</th>').join('')+'<th>최근 변동</th></tr></thead><tbody><tr><th>조회 상태</th>'+rows.map(r=>'<td>'+esc(state[r.status])+(r.complete===false?' · 부분':'')+'</td>').join('')+'<td>—</td></tr><tr><th>닉네임</th>'+rows.map(r=>'<td>'+esc(r.name||'—')+'</td>').join('')+'<td>—</td></tr>'+defs.map(([key,label,unit,up,d])=>'<tr><th>'+label+'</th>'+rows.map(r=>'<td>'+value(r,key,d)+'</td>').join('')+'<td>'+delta(key,unit,up,d)+'</td></tr>').join('')+'</tbody></table>';
  renderSeasonTrends(rows);
  $('seasonPlayerStatus').textContent='동일 회원번호 기준 · 카드 확인 '+rows.filter(r=>r.status==='card').length+'/'+rows.length+'개월';
 }catch(e){if(generation===seasonPlayerGeneration)$('seasonPlayerStatus').textContent='선수 비교 실패 · 다시 선택해 주세요.';}
}

function clearSeasonTrends(){const el=$('seasonTrends');el.hidden=true;el.replaceChildren();}
function renderSeasonTrends(rows){
 const el=$('seasonTrends'),defs=[['score','상대타수','타',false,0],['rank','공식 순위','위',false,0],['distance','평균 비거리','m',true,1],['putts','총 퍼트','타',false,0]];
 el.innerHTML=defs.map(([key,label,unit,up,d])=>{
  const model=Extras.seasonTrend(rows,key,up),n=model.points.length,w=Math.max(280,70+(n-1)*62),h=154,left=38,right=w-34,top=26,bottom=114;
  const x=i=>n>1?left+(right-left)*i/(n-1):(left+right)/2;
  const y=v=>top+(up?(model.max-v):(v-model.min))/(model.max-model.min)*(bottom-top);
  const month=s=>{const m=String(s).match(/(\d{4})년\s*(\d{1,2})월/);return m?m[1].slice(2)+'.'+m[2].padStart(2,'0'):s;};
  const value=v=>key==='score'?sign(v):fmt(v,d);
  const header='<div class="trend-heading"><h3>'+label+'</h3><small>'+(up?'높을수록 위':'낮을수록 위')+'</small></div>';
  if(!model.ticks.length)return '<article class="season-trend" data-trend="'+key+'">'+header+'<div class="trend-empty">확인된 기록 없음</div></article>';
  const grid=model.ticks.map(t=>'<line class="trend-gridline" x1="34" y1="'+y(t)+'" x2="'+(w-24)+'" y2="'+y(t)+'"/><text class="trend-axis" x="29" y="'+(y(t)+3)+'" text-anchor="end">'+esc(value(t))+'</text>').join('');
  const lines=model.segments.map(([a,b])=>'<line class="trend-line" x1="'+x(a)+'" y1="'+y(model.points[a].value)+'" x2="'+x(b)+'" y2="'+y(model.points[b].value)+'"/>').join('');
  const points=model.points.map(p=>'<text class="trend-axis" x="'+x(p.index)+'" y="140" text-anchor="middle">'+esc(month(p.label))+'</text>'+(p.value===null?'<text class="trend-gap" x="'+x(p.index)+'" y="99" text-anchor="middle">—</text>':'<circle class="trend-dot" cx="'+x(p.index)+'" cy="'+y(p.value)+'" r="4.5"/><text class="trend-value" x="'+x(p.index)+'" y="'+(y(p.value)-10)+'" text-anchor="middle">'+esc(value(p.value))+'</text>')).join('');
  const description=label+' ('+unit+') · '+model.points.map(p=>p.label+' '+(p.value===null?'미확인':value(p.value)+unit)).join(' · ');
  return '<article class="season-trend" data-trend="'+key+'">'+header+'<div class="trend-scroll"><svg class="trend-chart" viewBox="0 0 '+w+' '+h+'" style="min-width:'+w+'px" role="img" aria-label="'+esc(description)+'">'+grid+lines+points+'</svg></div></article>';
 }).join('');
 el.hidden=false;
}
