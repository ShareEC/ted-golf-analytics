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


let teeSource=null,teeView=null,teeAbort=null,approachView=null,approachAbort=null,puttingView=null,puttingAbort=null;
const teeLabels={fairway:'페어웨이',green:'그린·홀인',apron:'에이프런',rough:'러프',bunker:'벙커',ob:'OB',penalty:'페널티',drop:'드롭존',unknown:'미확인'};
function resetTee(){teeAbort?.abort();approachAbort?.abort();puttingAbort?.abort();teeAbort=null;approachAbort=null;puttingAbort=null;teeSource=null;teeView=null;approachView=null;puttingView=null;}
function setTeeSource(source){resetTee();teeSource=source;renderShotPanels();}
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
 if(!p||!source?.available(p.player)||teeView?.busy||approachView?.busy||puttingView?.busy)return;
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
 if(!p||!source?.available(p.player)||approachView?.busy||teeView?.busy||puttingView?.busy)return;
 const view=approachView,ctrl=new AbortController();approachAbort=ctrl;view.busy=true;view.message='어프로치 상세 조회 중…';renderShotPanels();
 const current=()=>approachView===view&&teeSource===source&&!ctrl.signal.aborted;
 try{const data=await source.loadApproach(p.player,(n,t)=>{if(current())$('approachStatus').textContent='샷 목록 확인 '+n+'/'+t+'홀';},ctrl.signal);
 if(current()){view.result=Extras.approachAnalysis(data.rows,data.expected);view.message=view.result.received===data.expected?'샷 목록 수신 완료 · 결과 확인 표본을 기준으로 해석하세요.':'일부 홀 미수신 · 확인된 목록만 분석합니다.';}}
 catch(e){if(current())view.message='어프로치 조회 실패 · 네트워크 또는 응답 오류';}
 finally{if(current()){view.busy=false;approachAbort=null;renderShotPanels();}}
}


function renderShotPanels(){
 renderTee();renderApproach();renderPutting();
 const p=ms?.[+$('player').value],locked=!!(teeView?.busy||approachView?.busy||puttingView?.busy);
 const enabled=ds?.kind==='best'&&p&&teeSource?.available(p.player)&&!locked;
 for(const id of ['teeLoad','approachLoad','puttingLoad'])$(id).disabled=!enabled;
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
 if(!p||!source?.available(p.player)||puttingView?.busy||teeView?.busy||approachView?.busy)return;
 const v=puttingView,ctrl=new AbortController();puttingAbort=ctrl;v.busy=true;v.message='퍼트 상세 조회 중…';renderShotPanels();
 const current=()=>puttingView===v&&teeSource===source&&!ctrl.signal.aborted;
 try{const data=await source.loadPutting(p.player,(n,t)=>{if(current())$('puttingStatus').textContent='샷 목록 확인 '+n+'/'+t+'홀';},ctrl.signal);
 if(current()){v.result=Extras.puttingShots(data.rows,data.expected);v.message=v.result.received===data.expected?'샷 목록 수신 완료 · 엄격 일치 표본만 표시합니다.':'일부 홀 미수신 · 확인된 목록만 분석합니다.';}}
 catch(e){if(current())v.message='퍼트 조회 실패 · 네트워크 또는 응답 오류';}
 finally{if(current()){v.busy=false;puttingAbort=null;renderShotPanels();}}
}

function updateSelection(){
 const p=ms?.[+$('player').value];
 $('selectionHint').textContent=p? p.player+' · '+sign(p.total)+' · '+(p.date||'날짜 미확인'):'';
 if(!p){$('personalQuickName').textContent='선택 선수';$('personalQuickDate').textContent='';$('personalQuick').innerHTML='';return;}
 $('personalQuickName').textContent=p.player;$('personalQuickDate').textContent=(p.date||'날짜 미확인')+' · '+(ds.kind==='demo'?'가상 라운드':ds.kind==='best'?'대표 라운드':'제공 이력의 최신 라운드');
 const rank=1+ms.filter(m=>m.total<p.total).length;
 $('personalQuick').innerHTML=[kpi('상대타수',sign(p.total),'총 '+p.strokes+'타'),kpi('표본 스코어 순위',rank+'위',ms.length+'명 기준'),kpi('평균 비거리',Number.isFinite(p.avgDistance)&&p.avgDistance>0?fmt(p.avgDistance,1)+'m':'—'),kpi('총 퍼트',fmt(p.putts,0)+'타')].join('');renderSnapshots();renderShotPanels();
}
function dashboardData(){for(const id of ['toolbar','selectionBar','viewNav','views'])$(id).hidden=false;$('mode').dataset.kind=ds.kind;$('status').dataset.state='success';$('rankSearch').value='';showRank(ms.map(m=>({name:m.player,rank:m.officialRank??1+ms.filter(x=>x.total<m.total).length,score:m.total})).sort((a,b)=>a.rank-b.rank),ds.kind==='demo'?'가상 데이터 · 공식 순위 아님':ds.kind==='history'?'제공 이력의 최신 라운드 · 표본 순위':'분석 가능 대표 라운드 · 공식 순위가 없으면 표본 순위');updateSelection();switchView(activeView,false);}
function startLive(){savePreference();resetTee();snapshotContext=null;ms=null;ds=null;holes=null;ranked=[];for(const id of ['rankPanel','toolbar','selectionBar','viewNav','views'])$(id).hidden=true;$('scope').textContent='';$('mode').textContent='조회 중';$('mode').dataset.kind='none';$('status').dataset.state='';$('rankSearch').value='';}
function rankReceived(rows,meta){$('mode').textContent='LIVE · 순위 수신';$('mode').dataset.kind='rank';$('scope').textContent=`${meta.eventName} · 첫 코스 · 공식 요약 ${meta.joinCount??'미확인'}명 / ${meta.roundCount??'미확인'}라운드` ;showRank(rows,'골프존 순위 API · '+new Date().toLocaleTimeString('ko-KR'),true);}
function initDashboard(){initSnapshots();$('teeLoad').onclick=loadSelectedTee;$('approachLoad').onclick=loadSelectedApproach;$('puttingLoad').onclick=loadSelectedPutting;for(const b of document.querySelectorAll('[data-view]'))b.onclick=()=>switchView(b.dataset.view);$('rankSearch').oninput=renderRank;$('rankSort').onchange=()=>setRankSort($('rankSort').value);$('rankDirection').onchange=renderRank;$('rankReset').onclick=()=>setRankSort('rank');$('player').addEventListener('change',()=>{updateSelection();savePreference()});$('rival').addEventListener('change',savePreference);$('mode').dataset.kind='none';}
