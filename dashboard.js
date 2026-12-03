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

function updateSelection(){
 const p=ms?.[+$('player').value];
 $('selectionHint').textContent=p? p.player+' · '+sign(p.total)+' · '+(p.date||'날짜 미확인'):'';
 if(!p){$('personalQuickName').textContent='선택 선수';$('personalQuickDate').textContent='';$('personalQuick').innerHTML='';return;}
 $('personalQuickName').textContent=p.player;$('personalQuickDate').textContent=(p.date||'날짜 미확인')+' · '+(ds.kind==='demo'?'가상 라운드':ds.kind==='best'?'대표 라운드':'제공 이력의 최신 라운드');
 const rank=1+ms.filter(m=>m.total<p.total).length;
 $('personalQuick').innerHTML=[kpi('상대타수',sign(p.total),'총 '+p.strokes+'타'),kpi('표본 스코어 순위',rank+'위',ms.length+'명 기준'),kpi('평균 비거리',Number.isFinite(p.avgDistance)&&p.avgDistance>0?fmt(p.avgDistance,1)+'m':'—'),kpi('총 퍼트',fmt(p.putts,0)+'타')].join('');
}
function dashboardData(){for(const id of ['toolbar','selectionBar','viewNav','views'])$(id).hidden=false;$('mode').dataset.kind=ds.kind;$('status').dataset.state='success';$('rankSearch').value='';showRank(ms.map(m=>({name:m.player,rank:m.officialRank??1+ms.filter(x=>x.total<m.total).length,score:m.total})).sort((a,b)=>a.rank-b.rank),ds.kind==='demo'?'가상 데이터 · 공식 순위 아님':ds.kind==='history'?'제공 이력의 최신 라운드 · 표본 순위':'분석 가능 대표 라운드 · 공식 순위가 없으면 표본 순위');updateSelection();switchView(activeView,false);}
function startLive(){savePreference();ms=null;ds=null;holes=null;ranked=[];for(const id of ['rankPanel','toolbar','selectionBar','viewNav','views'])$(id).hidden=true;$('scope').textContent='';$('mode').textContent='조회 중';$('mode').dataset.kind='none';$('status').dataset.state='';$('rankSearch').value='';}
function rankReceived(rows,meta){$('mode').textContent='LIVE · 순위 수신';$('mode').dataset.kind='rank';$('scope').textContent=`${meta.eventName} · 첫 코스 · 공식 요약 ${meta.joinCount??'미확인'}명 / ${meta.roundCount??'미확인'}라운드` ;showRank(rows,'골프존 순위 API · '+new Date().toLocaleTimeString('ko-KR'),true);}
function initDashboard(){for(const b of document.querySelectorAll('[data-view]'))b.onclick=()=>switchView(b.dataset.view);$('rankSearch').oninput=renderRank;$('rankSort').onchange=()=>setRankSort($('rankSort').value);$('rankDirection').onchange=renderRank;$('rankReset').onclick=()=>setRankSort('rank');$('player').addEventListener('change',()=>{updateSelection();savePreference()});$('rival').addEventListener('change',savePreference);$('mode').dataset.kind='none';}
