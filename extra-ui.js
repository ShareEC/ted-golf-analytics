'use strict';
const cardThemes={classic:{name:'클래식 그린',bg:'#0a2a1f',end:'#14573e',accent:'#f2c230',soft:'#cfe8d8'},navy:{name:'미드나이트 블루',bg:'#14233e',end:'#244a78',accent:'#a9d4ff',soft:'#d9e7ff'},black:{name:'블랙 골드',bg:'#191b20',end:'#343238',accent:'#eacb80',soft:'#e8ddc3'}};
function cardRecords(p){
 const best=[['홀인원',p.holes.filter(h=>h.par+h.score===1).length+'회'],['알바트로스',p.holes.filter(h=>h.score===-3).length+'회'],['이글',p.holes.filter(h=>h.score===-2).length+'회'],['버디',p.holes.filter(h=>h.score===-1).length+'회']];
 const data=ds.kind==='best'&&rankOrigin.startsWith('골프존')?officialTournamentRecords:null;
 if(!data)return {best,official:[],note:'대회 공식 기록 미연결'};
 const h=data.holeinone,n=h.rows.filter(r=>r.name===p.player).length,exact=h.complete&&h.matched===h.rows.length;
 const official=[['누적 홀인원',exact?n+'회':n?n+'회 이상':'미확인']];
 for(const r of data.multiple.filter(x=>x.mode==='accumulation'&&[1,2].includes(x.type))){
  const row=r.rows.find(x=>x.name===p.player);official.push(['누적 '+multiLabels[r.type-1],row?row.count+'개 · '+row.rank+'위': '미확인']);
 }
 for(const r of officialDistanceRanks||[]){const row=r.status==='ok'?r.rows.find(x=>x.name===p.player):null;official.push([distanceEventLabel(r.type),row?fmt(row.distance,2)+'m · '+row.rank+'위':'미확인']);}
 const rounds=ranked.find(r=>r.name===p.player)?.roundCount;official.push(['대회 참가',Number.isSafeInteger(rounds)?rounds+'회':'미확인']);
 return {best,official,note:'공식 반환 기록 기준 · 순위 목록 미등재는 미확인'};
}
function cardModel(p){const ch=Extras.challenges(p),rating=Extras.cardRating(p,ms),titles=Fun.playerAwards(p.player,awardResults);return {p,rating,records:cardRecords(p),character:Fun.character(p,ms),rank:1+ms.filter(m=>m.total<p.total).length,won:ch.filter(x=>x.done).length,eligible:ch.filter(x=>x.done!==null).length,medals:[1,2,3].map(rank=>titles.filter(x=>x.rank===rank).length),stats:[['총 타수',p.strokes],['상대타수',sign(p.total)],['평균 거리',p.avgDistance>0?fmt(p.avgDistance)+'m':'—'],['FIR',percent(p.fir)],['GIR',percent(p.gir)],['퍼팅',p.putts+'타']],theme:cardThemes[$('cardTheme').value]||cardThemes.classic};}
function renderPlayerCard(p){
 const m=cardModel(p),t=m.theme,r=m.rating;
 $('playerCard').innerHTML='<div class="collect-card upgraded-card" style="--card-bg:'+t.bg+';--card-end:'+t.end+';--card-accent:'+t.accent+';--card-soft:'+t.soft+'"><div class="card-top"><span>TED / PLAYER CARD</span><span>'+esc(ds.kind==='demo'?'DEMO':ds.kind==='best'?'BEST ROUND':'LATEST ROUND')+'</span></div><div class="card-hero"><div class="card-rating"><b>'+fmt(r.overall,0)+'</b><small>종합 백분위</small></div><div><div class="card-name">'+esc(p.player)+'</div><div class="card-role">'+esc(m.character.label)+'</div></div></div><div class="card-rank">표본 순위 '+m.rank+' / '+ms.length+' · 도전 '+m.won+'/'+m.eligible+'</div><div class="card-abilities">'+r.dimensions.map(d=>'<div><span>'+esc(d.label)+'</span><b>'+fmt(d.score,0)+'</b><i><em style="width:'+(d.score??0)+'%"></em></i></div>').join('')+'</div><div class="card-stats">'+m.stats.map(([n,v])=>'<div><small>'+esc(n)+'</small><b>'+esc(v)+'</b></div>').join('')+'</div><div class="card-medals">'+m.medals.map((n,i)=>'<div><b>'+(i+1)+'위 · '+n+'개</b></div>').join('')+'</div><div class="card-foot">대표 라운드 특별 기록</div><div class="card-stats">'+m.records.best.map(([n,v])=>'<div><small>'+esc(n)+'</small><b>'+esc(v)+'</b></div>').join('')+'</div>'+(m.records.official.length?'<div class="card-foot">대회 공식 누적 · 특별 기록</div><div class="card-stats">'+m.records.official.map(([n,v])=>'<div><small>'+esc(n)+'</small><b>'+esc(v)+'</b></div>').join('')+'</div><div class="card-foot">'+esc(m.records.note)+'</div>':'')+'<div class="card-foot">'+esc(ds.eventName)+' · '+esc(p.date||'날짜 미확인')+'</div><div class="card-foot">단일 비교 라운드 · 비공식 · 유효 능력치 '+r.valid+'/4</div></div>';
 $('downloadCard').disabled=false;
}
function renderExtras(p){const ch=Extras.challenges(p),won=ch.filter(x=>x.done).length,eligible=ch.filter(x=>x.done!==null).length;renderPlayerCard(p);
$('challengeCount').textContent=`${won} / ${eligible} 달성 · 미확인 ${ch.length-eligible}`;$('challengeList').innerHTML=ch.map(x=>`<div class="challenge ${x.done===true?'achieved':''}"><span class="challenge-icon">${x.done===true?'✓':x.done===false?'○':'?'}</span><div><b>${esc(x.title)}</b><small>${esc(x.rule)}</small><small>기록 ${x.value===null?'미확인':esc(fmt(x.value,Number.isInteger(x.value)?0:1)+x.unit)}</small></div><span class="challenge-state">${x.done===true?'달성':x.done===false?'미달성':'미확인'}</span></div>`).join('');
const sim=Extras.similar(p,ms);$('similarPlayers').innerHTML=sim.length?sim.slice(0,3).map(x=>`<div class="similar-row"><b>${esc(x.player)}</b><div class="bar"><i style="width:${x.score}%"></i></div><span>${fmt(x.score,0)}/100</span></div>`).join(''):'<p class="small">4개 공통 능력치 및 지표별 유효 참가자 3명 이상 필요</p>';
}

function exportPlayerCard(){
 const p=ms[+$('player').value]||ms[0];if(ds.kind!=='demo'&&!confirm('참가자 기록 이미지 저장 및 공유 권한을 확인했습니까?'))return;
 const m=cardModel(p),t=m.theme,cv=document.createElement('canvas');cv.width=900;const recordHeight=200+(m.records.official.length?90+Math.ceil(m.records.official.length/2)*86:0);cv.height=1320+recordHeight;const ctx=cv.getContext('2d'),bg=ctx.createLinearGradient(0,0,900,cv.height);bg.addColorStop(0,t.bg);bg.addColorStop(1,t.end);ctx.fillStyle=bg;ctx.fillRect(0,0,900,cv.height);
 const box=(x,y,w,h,r)=>{ctx.beginPath();if(ctx.roundRect)ctx.roundRect(x,y,w,h,r);else ctx.rect(x,y,w,h)};
 const text=(s,x,y,size,color='#ffffff',weight='600',max=770)=>{ctx.font=weight+' '+size+'px "Pretendard Variable", Pretendard, "Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", system-ui, sans-serif';ctx.fillStyle=color;ctx.fillText(String(s),x,y,max)};
 ctx.strokeStyle=t.accent;ctx.lineWidth=2;box(22,22,856,cv.height-44,32);ctx.stroke();
 text('TED / PLAYER CARD',60,90,30,t.accent,'700');text(ds.kind==='demo'?'DEMO · 가상 기록':'비공식 대표 라운드',60,132,24,t.soft);
 text(fmt(m.rating.overall,0),60,250,96,t.accent,'800',170);text('종합 백분위',60,286,23,t.soft,'600',165);
 text(p.player,260,217,60,'#ffffff','800',570);text(m.character.label,260,270,30,t.soft,'600',570);
 text('표본 순위 '+m.rank+' / '+ms.length+' · 도전 '+m.won+'/'+m.eligible,60,340,27,t.soft);
 m.rating.dimensions.forEach((d,i)=>{const x=60+(i%2)*400,y=400+Math.floor(i/2)*94;text(d.label,x,y,25,t.soft);text(fmt(d.score,0),x+300,y,27,'#ffffff','700',70);ctx.fillStyle='rgba(255,255,255,.15)';ctx.fillRect(x,y+16,365,9);ctx.fillStyle=t.accent;ctx.fillRect(x,y+16,365*(d.score??0)/100,9);});
 m.stats.forEach(([n,v],i)=>{const x=60+(i%2)*400,y=665+Math.floor(i/2)*130;ctx.fillStyle='rgba(255,255,255,.08)';box(x,y,380,112,15);ctx.fill();text(n,x+18,y+36,24,t.soft);text(v,x+18,y+83,40,'#fff','700',340)});
 m.medals.forEach((n,i)=>{const x=60+i*265;ctx.fillStyle='rgba(255,255,255,.08)';box(x,1060,245,68,12);ctx.fill();text((i+1)+'위 · '+n+'개',x+14,1104,29,t.accent,'700',215)});
 const drawRecords=(label,rows,y)=>{text(label,60,y,27,t.accent,'700');rows.forEach(([n,v],i)=>{const x=60+i%2*400,top=y+28+Math.floor(i/2)*86;ctx.fillStyle='rgba(255,255,255,.08)';box(x,top,380,76,10);ctx.fill();text(n,x+12,top+26,22,t.soft);text(v,x+12,top+58,26,'#fff','700',350);});};
 drawRecords('대표 라운드 특별 기록',m.records.best,1160);
 if(m.records.official.length){drawRecords('대회 공식 누적 · 특별 기록',m.records.official,1380);text(m.records.note,60,1420+Math.ceil(m.records.official.length/2)*86,20,t.soft);}
 text(ds.eventName,60,1186+recordHeight,28,t.soft);text(p.date||'날짜 미확인',60,1224+recordHeight,24,t.soft);text('대표 라운드 분석 · 비공식 · 유효 능력치 '+m.rating.valid+'/4',60,1260+recordHeight,22,t.soft);
 cv.toBlob(blob=>{if(!blob)return;const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='TED-player-card.png';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)},'image/png');
}
document.getElementById('downloadCard').addEventListener('click',exportPlayerCard);
document.getElementById('cardTheme').addEventListener('change',()=>{if(ms?.length)renderPlayerCard(ms[+$('player').value]||ms[0])});


