'use strict';
function renderCompetition(){renderRivals();}
function renderRivals(){const p=ms[+$('player').value]||ms[0];$('recommendedRivals').innerHTML=Competition.rivals(p,ms).slice(0,3).map(r=>`<div class="similar-row"><b>${esc(r.name)}</b><span>상대타수 차이 ${sign(r.diff)}</span><button data-rival="${ms.findIndex(m=>m.player===r.name)}">비교</button></div>`).join('')||'<p>비교 상대 없음</p>';$('recommendedRivals').querySelectorAll('button').forEach(b=>b.onclick=()=>{$('rival').value=b.dataset.rival;player();switchView('compare')});}

