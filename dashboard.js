'use strict';
let ranked=[], rankOrigin='', rankPartial=false, activeView='overview';
const viewKeys=['overview','personal','compare','course'];
const prefKey='ted-golf-1340303-selection-v1';
let lastPreference=null;
function readPreference(){try{return JSON.parse(sessionStorage.getItem(prefKey)||'null')||lastPreference}catch(e){return lastPreference}}
function savePreference(){if(!ds||ds.kind!=='best'||!ms?.length)return;lastPreference={view:activeView,player:ms[+$('player').value]?.player||null,rival:ms[+$('rival').value]?.player||null};try{sessionStorage.setItem(prefKey,JSON.stringify(lastPreference))}catch(e){/* blocked storage: in-memory only */}}
function restorePreference(){activeView='overview';if(ds.kind!=='best')return;const saved=readPreference();if(!saved)return;for(const id of ['player','rival']){const i=ms.findIndex(m=>m.player===saved[id]);if(i>=0)$(id).value=String(i)}if(viewKeys.includes(saved.view))activeView=saved.view;}
function switchView(key,scroll=true){if(!viewKeys.includes(key))return;activeView=key;$('rankPanel').hidden=key!=='overview'||!ranked.length;for(const page of document.querySelectorAll('[data-page]'))page.hidden=page.dataset.page!==key;for(const button of document.querySelectorAll('[data-view]'))button.setAttribute('aria-pressed',String(button.dataset.view===key));savePreference();if(scroll)window.scrollTo({top:0,left:0,behavior:'instant'});}
function showRank(rows,origin,partial=false){ranked=rows;rankOrigin=origin;rankPartial=partial;$('rankPanel').hidden=!rows.length||(!$('views').hidden&&activeView!=='overview');renderRank();}
const rankColumns=[['rank','순위','asc'],['name','참가자','asc'],['score','상대타수','asc'],['avgDistance','평균 비거리','desc'],['fir','FIR','desc'],['gir','GIR','desc'],['putts','퍼트','asc']];
function rankColumn(key){return rankColumns.find(c=>c[0]===key)||rankColumns[0];}
function setRankSort(key,toggle=false){const col=rankColumn(key),same=$('rankSort').value===col[0];$('rankDirection').value=toggle&&same?($('rankDirection').value==='asc'?'desc':'asc'):col[2];$('rankSort').value=col[0];renderRank();}
function sortedRank(rows,metrics,key,direction){
 const value=r=>key==='rank'?r.rank:key==='name'?r.name:key==='score'?r.score:metrics.get(r.name)?.[key];
 const valid=v=>key==='name'?typeof v==='string'&&v.trim().length>0:Number.isFinite(v);
 const factor=direction==='desc'?-1:1;
 return rows.slice().sort((a,b)=>{const av=value(a),bv=value(b),va=valid(av),vb=valid(bv);if(va!==vb)return va?-1:1;if(va&&vb){const d=key==='name'?av.localeCompare(bv,'ko',{numeric:true}):av-bv;if(d)return d*factor;}return (a.rank??Infinity)-(b.rank??Infinity)||a.name.localeCompare(b.name,'ko',{numeric:true});});
}
function renderRank(){
 const q=$('rankSearch').value.trim().toLocaleLowerCase(),sort=rankColumn($('rankSort').value)[0],asc=$('rankDirection').value!=='desc',direction=asc?'asc':'desc',metricByName=new Map((ms||[]).map(m=>[m.player,m])),rows=sortedRank(ranked.filter(r=>r.name.toLocaleLowerCase().includes(q)),metricByName,sort,direction);
 $('rankCount').textContent=rows.length+' / '+ranked.length+'명';
 $('rankNote').textContent=rankOrigin+(rankPartial?' · 상세 스코어카드 조회 전 또는 일부 실패: 분석 가능 선수만 상세 보기 제공':'');
 const focusKey=document.activeElement?.dataset?.rankKey,table=$('rankRows'),scrollLeft=table.scrollLeft,scrollTop=table.scrollTop;
 const head=rankColumns.map(([key,label])=>'<th scope="col"'+(sort===key?' aria-sort="'+(asc?'ascending':'descending')+'"':'')+'><button type="button" class="rank-sort-button" data-rank-key="'+key+'" title="'+label+' 기준 정렬">'+label+' <span aria-hidden="true">'+(sort===key?(asc?'▲':'▼'):'↕')+'</span></button></th>').join('');
 table.innerHTML='<table><thead><tr>'+head+'<th scope="col">분석</th></tr></thead><tbody>'+rows.map(r=>{const i=ms&&ds&&rankOrigin.startsWith('골프존')&&ds.kind!=='best'?-1:(ms||[]).findIndex(m=>m.player===r.name);return '<tr data-rank="'+esc(r.rank??'')+'"><td><span class="rankno">'+esc(r.rank??'—')+'</span></td><td class="rankname" title="'+esc(r.name)+'">'+esc(r.name)+'</td><td class="'+(r.score<0?'good':'')+'">'+sign(r.score)+'</td><td>'+(i>=0&&Number.isFinite(ms[i].avgDistance)?fmt(ms[i].avgDistance,1)+'m':'—')+'</td><td>'+(i>=0?percent(ms[i].fir):'—')+'</td><td>'+(i>=0?percent(ms[i].gir):'—')+'</td><td>'+(i>=0?fmt(ms[i].putts,0):'—')+'</td><td>'+(i>=0?'<button data-player-index="'+i+'">내 기록</button>':'미확인')+'</td></tr>'}).join('')+'</tbody></table>'+(rows.length?'':'<p>검색 결과 없음</p>');
 for(const b of table.querySelectorAll('[data-rank-key]'))b.onclick=()=>setRankSort(b.dataset.rankKey,true);
 for(const b of table.querySelectorAll('[data-player-index]'))b.onclick=()=>{$('player').value=b.dataset.playerIndex;player();renderRivals();updateSelection();switchView('personal')};
 if(focusKey&&rankColumns.some(c=>c[0]===focusKey))table.querySelector('[data-rank-key="'+focusKey+'"]')?.focus({preventScroll:true});
 table.scrollLeft=scrollLeft;table.scrollTop=scrollTop;
}


const snapshotKey='ted-golf-1340303-snapshots-v1';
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
 const history=Extras.appendSnapshot(state.history,next);
 if(history.length!==state.history.length||history.at(-1)!==state.history.at(-1))if(!writeSnapshots(history))snapshotContext.reason='스냅샷 저장 실패';
}
function setSnapshotContext(result){
 snapshotContext={eligible:result.snapshotEligible===true,scope:'1340303:'+ds.courseKey+':'+ms[0].holes.map(h=>h.par).join(','),ranking:result.ranking,reason:result.snapshotEligible?'':'상세 조회 누락 또는 닉네임 중복·미확인으로 신규 저장 보류'};
 captureSnapshot();renderSnapshots();
}
function renderSnapshots(){
 const state=snapshotState(),ctx=snapshotContext,history=ctx?state.history.filter(s=>s.scope===ctx.scope):[],last=history.at(-1),prev=history.at(-2),diff=last&&prev?Extras.snapshotChanges(prev,last):null;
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
   if(r.rankDelta)parts.push('순위 '+r.oldRank+' → '+r.rank+' ('+(r.rankDelta>0?'↑ ':'↓ ')+Math.abs(r.rankDelta)+'계단)');
   if(r.added.length)parts.push('새 분석 타이틀 '+r.added.map(medal).join(', '));
   if(r.lost.length)parts.push('분석 타이틀 제외 '+r.lost.map(medal).join(', '));
   if(r.moved.length)parts.push('타이틀 순위 변화 '+r.moved.map(t=>esc(titleLabels.get(t[0])||t[0])+' '+t[1]+'→'+t[2]+'위').join(', '));
   news.push('<li><b>'+esc(r.name)+'</b> · '+parts.join(' / ')+'</li>');
  }
 }
 $('snapshotNews').innerHTML=!state.enabled||!ctx?'':!last?'<p>첫 유효 조회부터 기준 기록을 생성합니다.</p>':!prev?'<p>기준 기록 저장 완료. 이후 변경된 조회 결과와 비교합니다.</p>':'<div class="snapshot-period">'+snapshotDate(prev.at)+' → '+snapshotDate(last.at)+'</div>'+(diff?.rosterChanged?'<p class="small">관측 참가자 구성이 달라졌습니다. 상대 순위 및 타이틀은 표본 변화의 영향을 받을 수 있습니다.</p>':'')+'<ul class="snapshot-news">'+(news.join('')||'<li>확인된 변화 없음</li>')+'</ul>';
 const p=ms?.[+$('player').value],timeline=p&&ctx?Extras.playerTimeline(state.history,ctx.scope,p.player):[];
 $('playerSnapshotPanel').hidden=!state.enabled||!ctx||!p;
 $('playerSnapshotNote').textContent='동일 표시 닉네임을 기준으로 비교한 저장된 관측값입니다. 실제 라운드 날짜·전체 경기 이력·동일인 여부를 보장하지 않습니다.';
 $('playerSnapshotRows').innerHTML=timeline.length?'<table><thead><tr><th>관측 시점</th><th>순위</th><th>대표타수</th><th>분석 타이틀</th></tr></thead><tbody>'+timeline.slice().reverse().map(x=>'<tr><td>'+snapshotDate(x.at)+'</td><td>'+(x.row?x.row.rank+'위':'미확인')+'</td><td>'+(x.row?sign(x.row.score):'—')+'</td><td>'+(x.row?x.row.titles.length+'개':'—')+'</td></tr>').join('')+'</tbody></table>':'<p>저장된 관측 기록 없음</p>';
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
 $('snapshotClear').onclick=()=>{if(!confirm('이 브라우저에 저장된 모든 대회 관측 기록을 삭제하고 추적을 중지할까요?'))return;try{localStorage.removeItem(snapshotKey);renderSnapshots()}catch(e){$('snapshotStatus').textContent='저장 기록 삭제 실패 · 브라우저 저장소 접근 제한'};};
}

function updateSelection(){
 const p=ms?.[+$('player').value];
 $('selectionHint').textContent=p? p.player+' · '+sign(p.total)+' · '+(p.date||'날짜 미확인'):'';
 if(!p){$('personalQuickName').textContent='선택 선수';$('personalQuickDate').textContent='';$('personalQuick').innerHTML='';return;}
 $('personalQuickName').textContent=p.player;$('personalQuickDate').textContent=(p.date||'날짜 미확인')+' · '+(ds.kind==='demo'?'가상 라운드':ds.kind==='best'?'대표 라운드':'제공 이력의 최신 라운드');
 const rank=1+ms.filter(m=>m.total<p.total).length;
 $('personalQuick').innerHTML=[kpi('상대타수',sign(p.total),'총 '+p.strokes+'타'),kpi('표본 스코어 순위',rank+'위',ms.length+'명 기준'),kpi('평균 비거리',Number.isFinite(p.avgDistance)&&p.avgDistance>0?fmt(p.avgDistance,1)+'m':'—'),kpi('총 퍼트',fmt(p.putts,0)+'타')].join('');renderSnapshots();
}
function dashboardData(){for(const id of ['toolbar','selectionBar','viewNav','views'])$(id).hidden=false;$('mode').dataset.kind=ds.kind;$('status').dataset.state='success';$('rankSearch').value='';showRank(ms.map(m=>({name:m.player,rank:m.officialRank??1+ms.filter(x=>x.total<m.total).length,score:m.total})).sort((a,b)=>a.rank-b.rank),ds.kind==='demo'?'가상 데이터 · 공식 순위 아님':ds.kind==='history'?'제공 이력의 최신 라운드 · 표본 순위':'분석 가능 대표 라운드 · 공식 순위가 없으면 표본 순위');updateSelection();switchView(activeView,false);}
function startLive(){savePreference();snapshotContext=null;ms=null;ds=null;holes=null;ranked=[];for(const id of ['rankPanel','toolbar','selectionBar','viewNav','views'])$(id).hidden=true;$('scope').textContent='';$('mode').textContent='조회 중';$('mode').dataset.kind='none';$('status').dataset.state='';$('rankSearch').value='';}
function rankReceived(rows,meta){$('mode').textContent='LIVE · 순위 수신';$('mode').dataset.kind='rank';$('scope').textContent=`${meta.eventName} · 첫 코스 · 공식 요약 ${meta.joinCount??'미확인'}명 / ${meta.roundCount??'미확인'}라운드` ;showRank(rows,'골프존 순위 API · '+new Date().toLocaleTimeString('ko-KR'),true);}
function initDashboard(){initSnapshots();for(const b of document.querySelectorAll('[data-view]'))b.onclick=()=>switchView(b.dataset.view);$('rankSearch').oninput=renderRank;$('rankSort').onchange=()=>setRankSort($('rankSort').value);$('rankDirection').onchange=renderRank;$('rankReset').onclick=()=>setRankSort('rank');$('player').addEventListener('change',()=>{updateSelection();savePreference()});$('rival').addEventListener('change',savePreference);$('mode').dataset.kind='none';}
