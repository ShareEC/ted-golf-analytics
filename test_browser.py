from playwright.sync_api import sync_playwright
from pathlib import Path
import json, os, shutil, struct, re
from urllib.parse import urlparse, parse_qs
output=Path(os.environ.get('TED_TEST_OUTPUT','test-output')).resolve();output.mkdir(parents=True,exist_ok=True)
base=Path(__file__).resolve().parent
with sync_playwright() as p:
 chromium=os.environ.get('TED_CHROMIUM') or shutil.which('chromium')
 b=p.chromium.launch(**({'executable_path':chromium} if chromium else {}),headless=True,args=['--no-sandbox'])
 page=b.new_page(viewport={'width':1360,'height':1000})
 page.route('https://i.gzcdn.net/**',lambda r:r.fulfill(status=404))
 page.route('https://nasmothumbnail.golfzon.com/**',lambda r:r.fulfill(status=404))
 page.route('https://lobby.golfzon.com/**/details/hole-info',lambda r:r.fulfill(status=503,headers={'Access-Control-Allow-Origin':'*'}))
 errs=[];page.on('pageerror',lambda e:(errs.append(str(e)),print('BROWSER ERROR:',str(e),flush=True)))
 html=(base/'index.html').read_text()
 for name in ['metrics.js','api.js','fun.js','terrain-reference.js','extras.js','extra-ui.js','competition.js','competition-ui.js','dashboard.js','app.js']:
  html,n=re.subn(r'<script src="'+re.escape(name)+r'(?:\?[^" ]*)?"></script>',lambda _: '<script>'+ (base/name).read_text()+'</script>',html)
  assert n==1,name
 page.route('https://fairway.golfzon.com/**',lambda r:r.fulfill(status=503,headers={'Access-Control-Allow-Origin':'*'}));page.route('https://ted-browser-test.invalid/**',lambda r:r.fulfill(status=200,content_type='text/html',body=html));page.goto('https://ted-browser-test.invalid/?event=1340303');page.wait_for_function("document.getElementById('status').textContent.includes('조회 실패')");assert '오류/제약' in page.locator('#connectionSummary').inner_text();assert page.locator('#views').is_hidden();assert page.locator('#permission').count()==0;assert page.locator('#names').count()==0;page.locator('#sourceTools').evaluate('(e)=>e.hidden=false');page.locator('#demo').click();page.wait_for_selector('#viewNav');assert page.locator('#rankRows tbody tr').count()==8;page.locator('#rankSearch').fill('버디');assert page.locator('#rankRows tbody tr').count()==1;page.locator('#rankRows button[data-player-index]').click();assert page.locator('#view-personal').is_visible();assert page.locator('#player').input_value()=='1';page.locator('#player').select_option('0');page.locator('[data-view=compare]').click();assert page.locator('#competitionPanel').count()==0;assert page.locator('#recommendedRivals button').count()==3
 # R13: data-first dashboard and no scrambling metrics.
 page.locator('[data-view=overview]').click()
 assert page.locator('#overviewKpis .kpi').count()==4
 assert page.locator('.masthead').bounding_box()['height']<95
 assert page.locator('#overviewKpis').is_visible()
 page.locator('[data-view=personal]').click()
 assert page.locator('#radar .ability-gauge').count()==4
 assert '스크램블링' not in page.locator('#view-personal').inner_text()
 assert '스코어 관리' in page.locator('#radar').inner_text()
 page.locator('[data-jump-panel=holeShotPanel]').click()
 assert page.locator('#holeShotPanel').is_visible()
 page.locator('[data-view=compare]').click()
 assert '스크램블링' not in page.locator('#versus').inner_text()
 page.locator('[data-view=overview]').click()
 assert '리커버리 마스터' not in page.locator('#awards').inner_text()
 # R14: panel grid, independent charts and live theme switch.
 assert page.evaluate("document.documentElement.dataset.theme")=='dark'
 assert page.locator('#overviewCharts').is_visible()
 assert sum(int(x) for x in page.locator('#scoreHistogram .hist-track span').all_text_contents())==8
 assert page.locator('#distanceLeaders .monitor-bar-row').count()==5
 assert page.locator('#rankMain').bounding_box()['x'] < page.locator('#overviewCharts').bounding_box()['x']
 page.locator('#themeToggle').click()
 assert page.evaluate("document.documentElement.dataset.theme")=='light'
 page.locator('#themeToggle').click()
 assert page.evaluate("document.documentElement.dataset.theme")=='dark'
 page.locator('#rankMain .panel-expand').click();assert page.locator('#rankMain').evaluate("e=>e.classList.contains('panel-maximized')");page.keyboard.press('Escape');assert not page.locator('#rankMain').evaluate("e=>e.classList.contains('panel-maximized')");page.screenshot(path=str(output/'monitor-overview.png'),full_page=False)
 page.locator('[data-view=personal]').click()
 assert page.locator('#radarPanel').is_visible() and page.locator('#roundMetricPanel').is_visible() and page.locator('#scorecardPanel').is_visible()
 page.screenshot(path=str(output/'monitor-personal.png'),full_page=False)
 # Course table defaults to 1–18, alternative sorting does not reorder the plot or heatmap.
 page.locator('[data-view=course]').click()
 assert page.locator('#courseStrategy').is_visible()
 page.locator('#courseReference > summary').click()
 assert page.locator('#courseSort').input_value()=='hole'
 expected=[str(i) for i in range(1,19)]
 assert page.locator('#courseTable tr[data-hole]').evaluate_all('(rows)=>rows.map(r=>r.dataset.hole)')==expected
 page.locator('#courseSort').select_option('difficulty')
 course_headers=page.locator('#courseTable th').all_text_contents()
 ranks=page.locator(f'#courseTable tr[data-hole] td:nth-child({course_headers.index("난이도 순위")+1})').all_text_contents()
 assert [int(r) for r in ranks]==sorted(int(r) for r in ranks)
 assert page.locator('#holebars .holebar b').all_text_contents()==expected
 page.locator('#courseSort').select_option('birdie')
 bird=[float(v.rstrip('%')) for v in page.locator(f'#courseTable tr[data-hole] td:nth-child({course_headers.index("버디 이하")+1})').all_text_contents()]
 assert bird==sorted(bird,reverse=True)
 page.locator('#courseSort').select_option('hole')
 assert page.locator('#courseTable tr[data-hole]').evaluate_all('(rows)=>rows.map(r=>r.dataset.hole)')==expected
 page.locator('#courseTable [data-course-shot="3"]').click()
 assert page.locator('#view-personal').is_visible()
 assert page.locator('#holeShotSelect').input_value()=='3'
 assert page.locator('#holeShotPanel').is_visible()
 page.locator('[data-view=overview]').click()
 page.locator('#rankSearch').fill('')
 for key,col,reverse in [('avgDistance',4,True),('fir',5,True),('gir',6,True),('putts',7,False)]:
  page.locator('#rankSort').select_option(key)
  vals=[float(v.rstrip('m%')) for v in page.locator(f'#rankRows tbody td:nth-child({col})').all_text_contents() if v!='—']
  assert vals==sorted(vals,reverse=reverse),key
 # Direct column sorting, toggle direction, preserve rank and reset.
 page.locator('#rankRows [data-rank-key=avgDistance]').click()
 assert page.locator('#rankDirection').input_value()=='desc'
 assert page.locator('#rankRows th[aria-sort=descending] [data-rank-key=avgDistance]').count()==1
 vals=[float(v.rstrip('m')) for v in page.locator('#rankRows tbody td:nth-child(4)').all_text_contents() if v!='—']
 assert vals==sorted(vals,reverse=True)
 page.locator('#rankRows [data-rank-key=avgDistance]').click()
 assert page.locator('#rankDirection').input_value()=='asc'
 vals=[float(v.rstrip('m')) for v in page.locator('#rankRows tbody td:nth-child(4)').all_text_contents() if v!='—']
 assert vals==sorted(vals)
 page.locator('#rankReset').click()
 assert page.locator('#rankSort').input_value()=='rank'
 assert page.locator('#rankDirection').input_value()=='asc'
 page.locator('#rankSort').select_option('rank')
 page.locator('[data-view=compare]').click()
 # Award filtering, linked player navigation and personal podium collection.
 page.locator('[data-view=overview]').click()
 assert page.locator('#awards .podium-card').count()==4
 assert page.locator('#insights').count()==0
 assert page.locator('#awardCount').inner_text().endswith('/4 유효')
 assert '철벽 수비' not in page.locator('#awards').inner_text()
 assert '퍼팅 방어왕' not in page.locator('#awards').inner_text()
 page.locator('#awardGroup').select_option('putt')
 assert page.locator('#awards .podium-card').count()<=1
 page.locator('#awardGroup').select_option('all')
 first_award=page.locator('#awards [data-award-player]').first
 selected=first_award.get_attribute('data-award-player')
 first_award.click()
 assert page.locator('#view-personal').is_visible()
 assert page.locator('#player').input_value()==selected
 assert page.locator('#myAwards .my-title').count()>=1
 page.locator('#player').select_option('0');page.locator('[data-view=compare]').click();page.locator('#rival').select_option('1')
 assert page.locator('#mode').inner_text().startswith('DEMO')
 page.locator('[data-view=overview]').click()
 assert page.locator('#individualRankPanel,#individualRankRows').count()==0
 assert page.locator('#awardsPanel').evaluate('e=>e.getBoundingClientRect().width>=document.getElementById("view-overview").getBoundingClientRect().width-2')
 assert page.locator('#titleRankRows table').count()==1
 assert page.locator('#challengeRankPanel').get_attribute('open') is None
 assert page.locator('#challengeRankRows table').count()==1
 page.locator('[data-view=course]').click()
 page.locator('#holeRankPanel > summary').click()
 page.locator('#holeRankSelect').select_option('18')
 assert page.locator('#holeRankRows tbody tr').count()==8
 assert page.locator('#holeRankRows .selected-hole-rank').count()==1
 page.locator('[data-view=personal]').click()
 page.locator('#rankSimulationPanel > summary').click()
 page.locator('#rankSave').evaluate("e=>{e.value='5';e.dispatchEvent(new Event('input'))}")
 assert page.locator('#rankSaveValue').inner_text()=='5타 절감'
 assert page.locator('#rankSimulation tbody tr').count()==3
 assert page.locator('#scorecard .scorecell').count()==18
 assert page.locator('#scoreDistribution tbody tr').count()==18
 assert page.locator('#eventSelect').input_value()=='1340303'
 assert page.locator('#matchplay .scorecell').count()==18
 assert page.locator('#dream .scorecell').count()==18
 assert page.locator('[data-view=battle], #teamBattle, #partnerPanel, #partnerResults').count()==0
 assert page.locator('#viewNav [data-view]').count()==6
 page.locator('[data-view=info]').click();assert page.locator('#qualityPanel').is_visible();assert page.locator('#analysisCatalog').is_visible();page.locator('[data-view=overview]').click()
 assert page.locator('#qualityPanel').is_hidden()
 page.locator('[data-view=course]').click();assert page.locator('#dreamPanel').is_visible()
 page.locator('[data-view=compare]').click();assert page.locator('#rivalRecommendations').is_visible();assert page.locator('#similarPanel').is_visible()
 assert page.locator('#historyPanel').is_hidden()
 page.locator('#rival').select_option('0');assert '다른 상대' in page.locator('#matchplay').inner_text()
 page.locator('#rival').select_option('1')
 assert page.locator('#challengeList .challenge').count()==10
 page.locator('#player').select_option(label='버디');page.locator('[data-view=personal]').click()
 assert page.locator('#playerCard .card-abilities>div').count()==4
 assert page.locator('#playerCard .card-medals>div').count()==3
 assert page.locator('#personalQuickName').text_content().strip()=='버디'
 assert page.locator('#personalQuick .kpi').count()==4
 assert '대회 참여' not in page.locator('#personalQuick').inner_text()
 assert page.locator('#collectPanel').get_attribute('open') is None
 page.locator('#collectPanel > summary').click()
 assert page.locator('#cardTheme').is_visible()
 assert page.locator('#playerCard .card-name').text_content().strip()=='버디'
 page.locator('#cardTheme').select_option('navy')
 assert '--card-bg:#14233e' in page.locator('#playerCard .collect-card').get_attribute('style')
 # Programmatic tab click avoids Playwright auto-scrolling the clicked element into view first.
 page.evaluate('document.getElementById("dashboardScroll").scrollTop=100000')
 assert page.evaluate('document.getElementById("dashboardScroll").scrollTop')>0
 page.locator('[data-view=course]').evaluate('(e)=>e.click()')
 page.wait_for_function('document.getElementById("dashboardScroll").scrollTop === 0')
 page.locator('[data-view=personal]').evaluate('(e)=>e.click()')
 page.wait_for_function('document.getElementById("dashboardScroll").scrollTop === 0')
 with page.expect_download() as dl:
  page.locator('#downloadCard').click()
 dl.value.save_as(str(output/'player-card.png'))
 png=(output/'player-card.png').read_bytes()
 assert png[:8]==b'\x89PNG\r\n\x1a\n' and png[12:16]==b'IHDR'
 assert all(300<=v<=5000 for v in struct.unpack('>II',png[16:24]))
 page.locator('#player').select_option('0')
 page.locator('[data-view=overview]').click();page.screenshot(path=str(output/'desktop.png'),full_page=True)
 page.locator('[data-view=personal]').click()
 assert page.locator('#personalQuickPanel').is_visible()
 page.locator('#challengesPanel > summary').click()
 assert page.locator('#challengeList').is_visible()
 page.locator('#challengesPanel > summary').click()
 assert page.locator('#challengeList').is_hidden()
 assert page.locator('#viewNav').evaluate("(e)=>getComputedStyle(e).position")!='fixed'
 page.set_viewport_size({'width':390,'height':844});
 assert page.locator('#viewNav').evaluate("(e)=>getComputedStyle(e).position")=='fixed'
 assert page.locator('#viewNav').evaluate("(e)=>Math.abs(e.getBoundingClientRect().bottom-innerHeight)<2")
 assert page.locator('#selectionBar').evaluate("(e)=>getComputedStyle(e).position")=='sticky'

 for view in ['overview','personal','compare','course']:
  page.locator('[data-view='+view+']').click();assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'),view
 for width in [320,360,390,768,1024,1360,1920,2560]:
  page.set_viewport_size({'width':width,'height':844})
  for view in ['overview','personal','compare','course','season','info']:
   page.locator('[data-view='+view+']').click()
   assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), (width,view)
   assert page.locator('#dashboardScroll').evaluate('e=>e.getBoundingClientRect().width>=document.querySelector("main").getBoundingClientRect().width-50'), (width,view,'dashboard width')
   assert page.locator('#view-'+view).evaluate('e=>e.getBoundingClientRect().width>=document.getElementById("dashboardScroll").clientWidth-24'), (width,view,'view width')
 page.set_viewport_size({'width':390,'height':844})
 page.locator('[data-view=overview]').click();page.screenshot(path=str(output/'mobile.png'),full_page=True)
 # Mock response to test adapter contract; not live verification.
 def respond(route):
  url=route.request.url
  if '/summary' in url: data={'ccInfo':[{'tsCode':'123'}],'wtmName':'테스트','joinCount':3,'roundCount':7}
  elif '/rank/stroke/' in url and parse_qs(urlparse(url).query).get('page')!=['1']: data=[]
  elif '/rank/' in url: data=[{'userNo':i,'pgCode':100+i,'rank':i,'score':0,'userNickname':'테스트'+str(i)} for i in range(1,4)]
  else: data={'scorecardInfo':{'avgDistance':220,'onFairway':50,'onGreen':100,'gameDate':'2026-12-01'},'scorecardHole':[{'holeNo':i,'basicPar':4,'score':0,'puttingCount':2} for i in range(1,19)]}
  route.fulfill(status=200,headers={'Access-Control-Allow-Origin':'*'},json={'data':data})
 page.unroute('https://fairway.golfzon.com/**');page.route('https://fairway.golfzon.com/**',respond)
 page.locator('[data-view=season]').click();page.locator('#seasonLoad').click()
 page.wait_for_function("!document.getElementById('seasonLoad').disabled")
 assert page.locator('#seasonSummary .season-month').count()==2
 assert page.locator('#seasonPlayer option').count()==4
 page.locator('#seasonPlayer').select_option('0')
 page.wait_for_function("document.getElementById('seasonPlayerStatus').textContent.includes('2/2')")
 assert '36타' in page.locator('#seasonPlayerRows').inner_text()
 assert '테스트1' in page.locator('#seasonPlayerRows').inner_text()
 assert page.locator('#seasonTrends .season-trend').count()==4
 assert page.locator('#seasonTrends .trend-dot').count()==8
 assert page.locator('#seasonTrends .trend-line').count()==4
 assert '36' in page.locator('[data-trend=putts] svg').get_attribute('aria-label')
 page.locator('#seasonPlayer').select_option('')
 assert page.locator('#seasonTrends').is_hidden()
 page.locator('#seasonPlayer').select_option('0')
 page.wait_for_function("document.getElementById('seasonPlayerStatus').textContent.includes('2/2')")
 for width in [320,768,1360,2560]:
  page.set_viewport_size({'width':width,'height':844})
  assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), ('season trend',width)
 page.set_viewport_size({'width':390,'height':844})
 
 page.screenshot(path=str(output/'season-mobile.png'),full_page=True)
 page.locator('[data-view=overview]').click()
 
 page.reload();page.wait_for_function("document.getElementById('mode').textContent.startsWith('BEST')")
 assert page.locator('#player option').count()==3
 assert '테스트1' in page.locator('#player').inner_text()
 page.locator('#player').select_option('1');page.locator('[data-view=compare]').click();page.locator('#rival').select_option('2');page.locator('[data-view=personal]').click()
 assert page.locator('#peerMetrics tbody tr').count()==8
 assert page.locator('#holeInsights .personal-hole').count()==18
 assert page.locator('#practiceGoals').inner_text().strip()
 page.locator('#live').click();page.wait_for_function("document.getElementById('mode').textContent.startsWith('BEST') && !document.getElementById('live').disabled")
 assert page.locator('#player').input_value()=='1';assert page.locator('#rival').input_value()=='2';assert page.locator('#view-personal').is_visible();assert page.locator('#rankPanel').is_hidden()
 page.locator('#live').click();page.wait_for_function("document.getElementById('mode').textContent.startsWith('BEST') && !document.getElementById('live').disabled")
 page.unroute('https://fairway.golfzon.com/**');page.route('https://fairway.golfzon.com/**',lambda r:r.fulfill(status=403,headers={'Access-Control-Allow-Origin':'*'}));page.locator('#live').click();page.wait_for_function("document.getElementById('status').textContent.includes('조회 실패')")
 assert page.locator('#mode').inner_text()=='미연결';assert page.locator('#views').is_hidden();assert not errs,errs
 # Rank-only fallback: summary/rank succeeds, scorecards fail.
 page.unroute('https://fairway.golfzon.com/**')
 def partial(route):
  if '/scorecard/' in route.request.url:route.fulfill(status=503,headers={'Access-Control-Allow-Origin':'*'})
  else:respond(route)
 page.route('https://fairway.golfzon.com/**',partial);page.locator('#live').click();page.wait_for_function("document.getElementById('status').textContent.includes('조회 실패')")
 assert page.locator('#mode').inner_text()=='LIVE · 순위 수신';assert page.locator('#rankRows tbody tr').count()==3;assert '테스트1' in page.locator('#rankRows').inner_text();assert page.locator('#views').is_hidden();assert page.locator('#rankRows button[data-player-index]').count()==0;assert not errs,errs
 print('Browser: player card PNG, achievements, individual comparison, demo, 18-hole cards, rivalry, mobile overflow, mocked API, nicknames, failure handling PASS')
 # Dedicated origin for localStorage regression tests (no live data is requested).
 tracking=b.new_page(viewport={'width':390,'height':844})
 tracking.route('https://i.gzcdn.net/**',lambda r:r.fulfill(status=404))
 tracking.route('https://nasmothumbnail.golfzon.com/**',lambda r:r.fulfill(status=404))
 tracking.route('https://lobby.golfzon.com/**/details/hole-info',lambda r:r.fulfill(status=503,headers={'Access-Control-Allow-Origin':'*'}))
 tracking.route('https://ted-snapshot-test.invalid/**',lambda r:r.fulfill(status=200,content_type='text/html',body=html))
 revision={'n':0,'partial':False,'participation':0,'missingCount':False}
 def snapshot_response(route):
  url=route.request.url
  if '/summary' in url:
   data={'ccInfo':[{'tsCode':'123'}],'wtmName':'스냅샷 테스트','joinCount':3,'holeinoneCount':1,'roundCount':7+revision['participation']}
  elif '/rank/distance/' in url:
   long='/1?' in url
   data={'courseName':'LAKE' if long else 'PINE','holeNo':6 if long else 7,'ranks':[{'userNo':1 if long else 2,'rank':1,'distance':303.9678 if long else .9279245}]}
  elif '/rank/holeinone/' in url:
   data=[{'userNo':1,'holeNo':6,'courseName':'PINE','holeinoneDate':'2026-12-01T09:00'}]
  elif '/rank/multiple-record/' in url:
   data=[{'userNo':1,'rank':1,'recordCount':4}]
  elif '/rank/stroke/' in url and parse_qs(urlparse(url).query).get('page')!=['1']: data=[]
  elif '/rank/' in url:
   data=[{'userNo':i,'pgCode':100+i,'rank':(1 if i==2 and revision['n'] else 2 if i==1 and revision['n'] else i),'score':(-1 if i==2 and revision['n'] else 0),'roundCount':None if revision['missingCount'] and i==2 else (3+revision['participation'] if i==1 else 2),'userNickname':'테스트'+str(i)} for i in range(1,4)]
  else:
   if revision['partial'] and '/103/3' in url:
    route.fulfill(status=503,headers={'Access-Control-Allow-Origin':'*'});return
   score=-1 if '/102/2' in url and revision['n'] else 0
   data={'scorecardInfo':{'avgDistance':220,'onFairway':50,'onGreen':100,'gameDate':'2026-12-01'},'scorecardHole':[{'holeNo':i,'basicPar':4,'score':score if i==1 else 0,'puttingCount':2} for i in range(1,19)]}
  route.fulfill(status=200,headers={'Access-Control-Allow-Origin':'*'},json={'data':data})
 tracking.route('https://fairway.golfzon.com/**',snapshot_response)
 tracking.goto('https://ted-snapshot-test.invalid/?event=1340303')
 def tracking_ready():
  tracking.wait_for_function("document.getElementById('mode').textContent.startsWith('BEST') && !document.getElementById('live').disabled")
 tracking_ready()
 assert '공식 참가자 목록과 수신 인원 일치' in tracking.locator('#participationNote').inner_text()
 assert '누적 라운드' not in tracking.locator('#participationSummary').inner_text()
 assert tracking.locator('#participationTop').inner_text()==''
 assert '303.97m' in tracking.locator('#officialDistanceRanks').inner_text()
 assert '0.93m' in tracking.locator('#officialDistanceRanks').inner_text()
 assert tracking.locator('#officialDistanceRanks tbody tr').count()==2
 assert '홀인원 1회' in tracking.locator('#officialHoleCount').inner_text()
 assert '테스트1' in tracking.locator('#officialHoleRows').inner_text()
 assert tracking.locator('#officialMultiRows tbody tr').count()==2
 assert '多보기' not in tracking.locator('#officialMultiRows').inner_text()
 assert '多양파' not in tracking.locator('#officialMultiRows').inner_text()
 assert '누적 홀인원' in tracking.locator('#playerCard').text_content()
 tracking.locator('#rankRows [data-rank-key=roundCount]').click()
 assert tracking.locator('#rankRows tbody tr').first.locator('td').nth(7).inner_text()=='3회'
 assert tracking.evaluate("localStorage.getItem('ted-golf-1340303-snapshots-v1')") is None
 tracking.locator('#snapshotPanel > summary').click()
 tracking.locator('#snapshotEnable').click()
 def snapshot_count():
  return tracking.evaluate("JSON.parse(localStorage.getItem('ted-golf-1340303-snapshots-v1')).history.length")
 assert snapshot_count()==1
 tracking.locator('#live').click();tracking_ready();assert snapshot_count()==1
 revision['participation']=1
 tracking.locator('#live').click();tracking_ready();assert snapshot_count()==2
 assert '누적 참여 3 → 4회 (+1회 증가)' in tracking.locator('#snapshotNews').inner_text()
 revision['n']=1
 tracking.locator('#live').click();tracking_ready();assert snapshot_count()==3
 assert '1타 개선' in tracking.locator('#snapshotNews').inner_text()
 tracking.locator('[data-view=personal]').click();tracking.locator('#player').select_option(label='테스트2')
 tracking.locator('#playerSnapshotPanel > summary').click()
 assert tracking.locator('#playerSnapshotRows tbody tr').count()==3
 assert '대회 참여' in tracking.locator('#personalQuick').inner_text()
 assert '2회' in tracking.locator('#personalQuick').inner_text()
 assert '0.93m' in tracking.locator('#personalDistanceRows').inner_text()
 assert '공식 순위권 외' in tracking.locator('#personalDistanceRows').inner_text()
 tracking.locator('[data-view=course]').click()
 tracking.locator('#courseReference > summary').click()
 assert '롱기스트' in tracking.locator('#courseTable tr[data-hole="15"]').inner_text()
 assert '니어리스트' in tracking.locator('#courseTable tr[data-hole="7"]').inner_text()
 tracking.locator('[data-view=personal]').click()
 assert tracking.locator('#playerSnapshotChart svg').count()==1
 revision['partial']=True
 tracking.locator('#live').click();tracking_ready();assert snapshot_count()==3
 revision['missingCount']=True
 tracking.locator('#live').click();tracking_ready();assert snapshot_count()==3
 assert '대회 참여' not in tracking.locator('#personalQuick').inner_text()
 tracking.locator('[data-view=overview]').click()
 assert tracking.locator('#rankRows [data-rank-key=roundCount]').count()==0
 assert '검증 보류' in tracking.locator('#participationNote').inner_text()
 assert tracking.locator('#participationTop').inner_text()==''
 tracking.on('dialog',lambda dialog:dialog.accept())
 if tracking.locator('#snapshotPanel').get_attribute('open') is None: tracking.locator('#snapshotPanel > summary').click()
 tracking.locator('#snapshotClear').click()
 assert tracking.evaluate("localStorage.getItem('ted-golf-1340303-snapshots-v1')") is None
 tracking.close()
 # Tee API fixtures: automatic selected hole only, all other requests explicit.
 tee=b.new_page(viewport={'width':390,'height':844})
 tee.route('https://i.gzcdn.net/**',lambda r:r.fulfill(status=404))
 tee.route('https://nasmothumbnail.golfzon.com/**',lambda r:r.fulfill(status=404))
 tee.route('https://lobby.golfzon.com/**/details/hole-info',lambda r:r.fulfill(status=503,headers={'Access-Control-Allow-Origin':'*'}))
 tee_errors=[];tee.on('pageerror',lambda e:tee_errors.append(str(e)))
 shot_requests=[]
 def tee_response(route):
  url=route.request.url
  if '/summary' in url:
   data={'ccInfo':[{'tsCode':'123',**({'ccNo':'100001080','ccName':'군산 CC - 토너먼트','outCourse':'OUT','inCourse':'IN'} if '/1354834/' in url else {})}],'wtmName':'티샷 테스트','joinCount':3,'roundCount':3}
  elif '/rank/stroke/' in url and parse_qs(urlparse(url).query).get('page')!=['1']: data=[]
  elif '/rank/' in url:
   data=[{'userNo':i,'pgCode':100+i,'rank':i,'score':0,'userNickname':'테스트'+str(i)} for i in range(1,4)]
  else:
   i=int(url.split('/')[-1])
   data={'scorecardInfo':{'userId':'test-uid-'+str(i),'avgDistance':220,'maxDistance':260,'onFairway':50,'onGreen':100,'gameDate':'2026-12-01'},'scorecardHole':[{'holeNo':h,'basicPar':5 if 'capture-test.invalid' in route.request.frame.url and h==4 else 3 if h==6 else 4,'score':0,'puttingCount':2} for h in range(1,19)]}
  route.fulfill(status=200,headers={'Access-Control-Allow-Origin':'*'},json={'data':data})
 def shot_response(route):
  url=route.request.url
  if '/details/hole-info' in url:
   route.fulfill(status=503,headers={'Access-Control-Allow-Origin':'*'});return
  shot_requests.append(url)
  h=int(url.split('/')[-2])
  if h==2:
   route.fulfill(status=503,headers={'Access-Control-Allow-Origin':'*'});return
  route.fulfill(status=200,headers={'Access-Control-Allow-Origin':'*'},json=[{'distance':145 if h==6 else 220+h,'ground':'그린' if h==6 else ('페어웨이' if h%2 else '러프'),'x':123,'y':456},{'distance':4 if h==6 else 110,'ground':'그린'},{'distance':2,'ground':'그린'},{'distance':1,'ground':'홀인'}])
 tee.route('https://tee-test.invalid/**',lambda r:r.fulfill(status=200,content_type='text/html',body=html))
 tee.route('https://fairway.golfzon.com/**',tee_response)
 tee.route('https://lobby.golfzon.com/**',shot_response)
 tee.goto('https://tee-test.invalid/?event=1340303')
 tee.wait_for_function("document.getElementById('mode').textContent.startsWith('BEST') && !document.getElementById('live').disabled")
 assert len(shot_requests)==0
 tee.locator('[data-view=personal]').click()
 tee.wait_for_function("document.querySelectorAll('#holeShotRows tbody tr').length===4")
 assert len(shot_requests)==1 and '/record/1/list' in shot_requests[0]
 assert tee.locator('#holeShotLoad').count()==0
 tee.locator('#teePanel > summary').click()
 assert '260.0m' in tee.locator('#teeSummary').inner_text()
 tee.locator('#teeLoad').click()
 tee.wait_for_function("document.getElementById('teeStatus').textContent.includes('일부 홀 미수신')")
 assert len(shot_requests)==15
 assert all('/101/course/test-uid-1/' in url for url in shot_requests)
 assert not any('/record/'+str(h)+'/list' in url for h in [6,7,15] for url in shot_requests)
 assert tee.locator('#teeDetails tbody tr').count()==15
 assert 'HTTP 503' in tee.locator('#teeDetails').inner_text()
 tee.locator('#approachPanel > summary').click()
 tee.locator('#approachLoad').click()
 tee.wait_for_function("document.getElementById('approachStatus').textContent.includes('일부 홀 미수신')")
 assert len(shot_requests)==17
 assert any('/record/6/list' in url for url in shot_requests)
 assert shot_requests.count(next(url for url in shot_requests if '/record/2/list' in url))==2
 assert tee.locator('#approachDetails .approach-band').count()==6
 assert '100.0%' in tee.locator('#approachDetails').inner_text()
 assert 'HTTP 503' in tee.locator('#approachDetails').inner_text()
 tee.locator('#puttingPanel > summary').click()
 assert '36타' in tee.locator('#puttingSummary').inner_text()
 assert tee.locator('#puttingSummary tbody tr').count()==18
 tee.locator('#puttingLoad').click()
 tee.wait_for_function("document.getElementById('puttingStatus').textContent.includes('일부 홀 미수신')")
 assert len(shot_requests)==18
 assert '엄격 일치 14홀' in tee.locator('#puttingDetails').inner_text()
 assert 'HTTP 503' in tee.locator('#puttingDetails').inner_text()
 assert tee.locator('#reportPanel').is_visible()
 tee.locator('#reportPanel > summary').click()
 assert '비퍼트 차이' in tee.locator('#reportBody').inner_text()
 tee.locator('#reportLoad').click()
 tee.wait_for_function("document.getElementById('reportStatus').textContent.includes('세 영역 상세 결과 반영') && !document.getElementById('reportLoad').disabled")
 assert len(shot_requests)==19
 assert '상세 미조회' not in tee.locator('#reportBody').inner_text()
 assert '수신 15/16홀' in tee.locator('#reportBody').inner_text()
 tee.evaluate("window.print=()=>{window.__printedReport=document.getElementById('printReport').innerHTML;window.dispatchEvent(new Event('afterprint'))}")
 tee.on('dialog',lambda dialog:dialog.accept())
 tee.locator('#reportPrint').click()
 assert 'PERSONAL PERFORMANCE REPORT' in tee.evaluate('window.__printedReport')
 tee.evaluate("document.getElementById('printReport').innerHTML=window.__printedReport;document.body.classList.add('report-print')")
 tee.pdf(path=str(output/'report.pdf'),format='A4',print_background=True,prefer_css_page_size=True)
 pdf=(output/'report.pdf').read_bytes()
 assert pdf.startswith(b'%PDF-') and len(pdf)>5000 and b'%%EOF' in pdf[-64:]
 tee.evaluate("document.body.classList.remove('report-print');document.getElementById('printReport').innerHTML=''")
 assert not tee.evaluate("document.body.classList.contains('report-print')")
 tee.locator('#player').select_option('1')
 assert '상세 미조회' in tee.locator('#reportBody').inner_text()
 assert tee.locator('#puttingDetails').inner_text()==''
 assert tee.locator('#approachDetails').inner_text()==''
 assert tee.locator('#teeDetails').inner_text()==''
 tee.wait_for_function("document.querySelectorAll('#holeShotRows tbody tr').length===4")
 assert len(shot_requests)==20 and '/102/course/test-uid-2/record/1/list' in shot_requests[-1]
 assert tee.locator('#teeDetails').inner_text()==''
 assert not tee_errors,tee_errors
 tee.close()
 # Isolated synthetic media and course fixture. No real CDN or participant data.
 media=b.new_page(viewport={'width':390,'height':844})
 media_errors=[];media.on('pageerror',lambda e:media_errors.append(str(e)))
 media_requests=[]
 media.route('https://media-test.invalid/**',lambda r:r.fulfill(status=200,content_type='text/html',body=html))
 media.route('https://fairway.golfzon.com/**',tee_response)
 media.route('https://i.gzcdn.net/**',lambda r:r.fulfill(status=404))
 media.route('https://i.gzcdn.net/images/cc/yardage/test-map.jpg',lambda r:r.fulfill(status=200,content_type='image/svg+xml',body='<svg xmlns="http://www.w3.org/2000/svg" width="351" height="541"><rect width="351" height="541" fill="#7baf78"/></svg>'))
 media.route('https://nasmothumbnail.golfzon.com/**',lambda r:r.fulfill(status=404))
 def media_response(route):
  url=route.request.url;media_requests.append(url)
  if '/details/hole-info' in url:
   data={'holeInfoList':[[{'basicPar':3 if g==0 and h==5 else 4,'backTee':400+g*10+h,'ladyTee':320+h,'mapUrl':'/yardage/test-map.jpg'} for h in range(9)] for g in range(2)]}
  elif '/record/1/list' in url:
   data=[{'distance':230,'ground':'페어웨이','x':6170,'y':6000,'teeX':6000,'teeY':6000,'ballFlight':'SYNTHETIC_FADE','ballData':{'launchAngle':12},'userId':'PRIVATE_TEST_ID'}]
  elif '/nasmo/tournament/' in url:
   data=[{'holeNo':1,'nasmoSeq':123,'tournamentNasmoSeq':123},{'holeNo':2,'nasmoSeq':124}]
  elif url.endswith('/nasmo/123'):
   data={'holeNo':1,'clubType':'DRIVER','carry':220,'ballFlight':2,'ballSpeed':65,'moviePath':'test/video.mp4','imagePath':'test/image.jpg'}
  else:
   route.fulfill(status=404,headers={'Access-Control-Allow-Origin':'*'});return
  route.fulfill(status=200,headers={'Access-Control-Allow-Origin':'*'},json=data)
 media.route('https://lobby.golfzon.com/**',media_response)
 media.goto('https://media-test.invalid/?event=1340303')
 media.wait_for_function("document.getElementById('mode').textContent.startsWith('BEST') && !document.getElementById('live').disabled")
 assert media.locator('#rankRows .player-avatar img').count()==3
 assert media_requests==[]
 media.locator('[data-view=personal]').click()
 assert media.locator('#personalAvatar img').count()==1
 assert media.locator('#scorecard [data-shot-hole]').count()==18
 assert media.locator('#holeShotPanel').is_visible()
 assert 'Par 4' in media.locator('#holeShotSummary').inner_text()
 assert media.locator('#holeShotSelect').input_value()=='1'
 assert media.locator('#holeShotLoad').count()==0
 media.wait_for_function("document.querySelectorAll('#holeShotRows tbody tr').length===1")
 assert '230.0m' in media.locator('#holeShotRows').inner_text()
 assert '개수 불일치' in media.locator('#holeShotRows').inner_text()
 assert 'SYNTHETIC_FADE' not in media.locator('#holeShotRows').inner_text()
 assert media.locator('#holeMapBody .map-point').count()==2
 assert media.locator('#holeMapBody .map-segment').count()==1
 media.wait_for_function("document.querySelector('#holeMapBody img')?.naturalWidth===351 && document.getElementById('holeMapStatus').textContent.includes('코스 배경 적용')")
 assert media.locator('#holeMapBody img').is_visible()
 assert media.locator('#holeMapShot,#holeMapImageLoad').count()==0
 media.locator('#holeMapTee').select_option('white')
 assert media.locator('#holeMapBody .map-point circle').first.get_attribute('cx')=='196.20'
 assert media.locator('#holeMapBody .map-point.muted,#holeMapBody .map-segment.muted').count()==0
 assert len(media_requests)==2
 media.locator('#scorecard [data-shot-hole="1"]').click()
 media.wait_for_function("document.querySelectorAll('#holeShotRows tbody tr').length===1")
 assert len(media_requests)==2
 media.locator('#holeShotSelect').select_option('7')
 assert media.locator('#holeShotLoad').count()==0
 assert '특수 측정' in media.locator('#holeShotStatus').inner_text()
 assert media.locator('#holeShotRows').inner_text()==''
 media.locator('#holeShotSelect').select_option('2')
 media.wait_for_function("document.getElementById('holeShotStatus').textContent.includes('HTTP 404')")
 assert len(media_requests)==3
 media_requests.clear()
 media.locator('#nasmoPanel > summary').click()
 media.locator('#nasmoLoad').click()
 media.wait_for_function("document.querySelectorAll('#nasmoClips button').length===2")
 assert len(media_requests)==1
 assert '/nasmo/tournament/101/1' in media_requests[0]
 media.locator('#nasmoClips button').first.click()
 media.wait_for_function("document.getElementById('nasmoVideo').getAttribute('src')?.endsWith('/test/video.mp4')")
 assert len(media_requests)==2
 assert '드라이버' in media.locator('#nasmoClipInfo').inner_text()
 media.locator('#player').select_option('1')
 assert media.locator('#nasmoVideo').is_hidden()
 assert media.locator('#nasmoVideo').get_attribute('src') is None
 assert media.locator('#nasmoClips button').count()==0
 assert media.locator('#holeShotPanel').is_visible()
 media.wait_for_function("document.querySelectorAll('#holeShotRows tbody tr').length===1")
 assert media.locator('#holeShotSelect').input_value()=='1'
 media.locator('[data-view=course]').click()
 media.locator('#courseReference > summary').click()
 media.wait_for_function("document.getElementById('courseLengthStatus').textContent.includes('18/18홀')")
 assert '3636m' in media.locator('#courseLengthTotals').inner_text()
 assert '3726m' in media.locator('#courseLengthTotals').inner_text()
 assert '400m' in media.locator('#courseTable tr[data-hole="1"]').inner_text()
 assert len(media_requests)==3
 media.locator('[data-view=personal]').click()
 media.wait_for_function("document.querySelector('#holeMapBody img')?.naturalWidth===351")
 assert media.locator('#holeMapBody img').is_visible()
 assert media.locator('#holeMapBody .map-point').count()==2
 assert len(media_requests)==3
 media.locator('#holeNasmoLoad').click()
 media.wait_for_function("document.getElementById('holeNasmoRows').textContent.includes('거리 유사 후보: 목록 1번') && !document.getElementById('holeNasmoLoad').disabled")
 assert '미확정' in media.locator('#holeNasmoRows').inner_text()
 for width in [320,390,768,1360]:
  media.set_viewport_size({'width':width,'height':844})
  assert media.evaluate('document.documentElement.scrollWidth <= innerWidth'), ('expanded map/video',width)
 media.set_viewport_size({'width':390,'height':844})
 media.screenshot(path=str(output/'hole-map.png'),full_page=True)
 assert '드라이버' in media.locator('#holeNasmoRows').inner_text()
 assert media.locator('#holeNasmoRows [data-hole-video]').count()==1
 assert len(media_requests)==5
 media.locator('#holeNasmoRows [data-hole-video]').click()
 media.wait_for_function("document.getElementById('holeNasmoVideo').getAttribute('src')?.endsWith('/test/video.mp4')")
 assert len(media_requests)==5
 media.locator('#holeShotSelect').select_option('7')
 assert media.locator('#holeMapPanel').is_hidden()
 assert media.locator('#holeNasmoPanel').is_hidden()
 assert media.locator('#holeNasmoVideo').get_attribute('src') is None
 assert media.locator('#schemaPanel').is_hidden()
 media.goto('https://media-test.invalid/?tools=1&event=1340303')
 media.wait_for_function("document.getElementById('mode').textContent.startsWith('BEST') && !document.getElementById('live').disabled")
 media.locator('[data-view=personal]').click()
 media.locator('#schemaPanel > summary').click()
 media.locator('#schemaLoad').click()
 media.wait_for_function("document.getElementById('schemaOutput').value.length>0")
 schema=json.loads(media.locator('#schemaOutput').input_value())
 assert schema['hole']==1
 assert any(f['path']=='$[].ballFlight' and f['candidate'] for f in schema['shot']['fields'])
 assert any(f['path']=='$.ballSpeed' and f['candidate'] for f in schema['nasmoDetail']['fields'])
 assert 'SYNTHETIC_FADE' not in json.dumps(schema) and 'PRIVATE_TEST_ID' not in json.dumps(schema)
 assert 'test/video.mp4' not in json.dumps(schema)
 media.locator('#player').select_option('2')
 assert media.locator('#schemaOutput').input_value()==''
 media.wait_for_function("document.querySelectorAll('#holeShotRows tbody tr').length===1")
 media_requests.clear()
 media.locator('#teePanel > summary').click()
 media.locator('#clubSamplePanel > summary').click()
 media.locator('#flightLoad').click()
 media.wait_for_function("document.getElementById('clubSampleResult').textContent.includes('상세 수신 1개') && !document.getElementById('clubSampleLoad').disabled")
 assert '클럽 확인 1개' in media.locator('#clubSampleResult').inner_text()
 assert '220.0m' in media.locator('#clubSampleResult').inner_text()
 assert '실패 1개' in media.locator('#clubSampleResult').inner_text()
 assert media.locator('#flightResult [data-flight-code="2"]').inner_text()=='100.0%'
 assert '분류 1개 · 미분류 0개' in media.locator('#flightResult').inner_text()
 media.locator('#flightClub').select_option('IRON')
 assert media.locator('#flightResult [data-flight-code="2"]').inner_text()=='—'
 media.locator('#flightClub').select_option('ALL')
 assert media.locator('#flightResult [data-flight-code="2"]').inner_text()=='100.0%'
 assert len(media_requests)==3
 media.locator('#landingSampleLoad').click()
 media.wait_for_function("document.getElementById('landingSampleResult').textContent.includes('1/16홀') && !document.getElementById('landingSampleLoad').disabled")
 assert '페어웨이' in media.locator('#landingSampleResult').inner_text()
 assert '100.0%' in media.locator('#landingSampleResult').inner_text()
 assert '구질 및 클럽별 적중률이 아닙니다' in media.locator('#landingSampleResult').inner_text()
 for width in [320,390,768,1360]:
  media.set_viewport_size({'width':width,'height':844})
  assert media.evaluate('document.documentElement.scrollWidth <= innerWidth'), ('expanded club/landing',width)
 media.set_viewport_size({'width':390,'height':844})
 assert len(media_requests)==18
 media.locator('#player').select_option('0')
 assert media.locator('#clubSampleResult').inner_text()==''
 assert media.locator('#flightResult').inner_text()==''
 assert media.locator('#landingSampleResult').inner_text()==''
 media.wait_for_function("document.querySelectorAll('#holeShotRows tbody tr').length===1")
 assert not media_errors,media_errors
 # R11: synthetic map + three independently identified raw/map pairs.
 media.evaluate("""()=>{
  const r={status:'ok',shots:[{teePosition:[100,100],position:[300,100]},{position:[200,170]}]};
  courseLengths=[{no:1,mapImage:'https://i.gzcdn.net/images/cc/yardage/test-map.jpg'}];
  document.getElementById('holeShotPanel').open=true;
  document.getElementById('holeMapPanel').hidden=false;
  document.getElementById('holeMapControls').hidden=true;
  renderUncalibratedShotMap({no:1},r,document.getElementById('holeMapBody'));
 }""")
 media.wait_for_function("document.querySelector('#holeMapBody img')?.naturalWidth===351")
 media.locator('#holeMapBody summary').first.click()
 im=media.locator('#holeMapBody img')
 for x,y in [(100,400),(100,200),(170,300)]:
  media.wait_for_function("!document.getElementById('shotCalPoint').disabled")
  box=im.bounding_box()
  im.click(position={'x':x*box['width']/351,'y':y*box['height']/541})
 assert '수동 근사 보정 통과' in media.locator('#shotCalResult').inner_text()
 media.wait_for_function("document.getElementById('holeMapStatus').textContent.includes('수동 근사 보정')")
 assert media.locator('#holeMapBody .shot-map-frame .map-point').count()==3
 assert media.locator('#holeMapBody .shot-map-frame svg').is_visible()
 assert media.locator('#holeMapBody .shot-map-frame svg').get_attribute('hidden') is None
 media.locator('#shotCalReset').click()
 assert '최소 3개' in media.locator('#shotCalResult').text_content()
 assert media.locator('#holeMapBody .shot-map-frame .map-point').count()==0
 # R18: a second independent tee-relative sample permits persisted reuse.
 media.evaluate("""()=>{
  mediaSource={courseId:'100001081'};
  window.r18first={no:1,name:'sample-a'};
  window.r18r1={status:'ok',shots:[{teePosition:[100,100],position:[300,100]},{position:[200,170]}]};
  renderUncalibratedShotMap(window.r18first,window.r18r1,document.getElementById('holeMapBody'));
 }""")
 media.locator('#shotCalTee').select_option('black')
 media.locator('#holeMapBody summary').first.click()
 def set_refs(points):
  for x,y in points:
   media.wait_for_function("!document.getElementById('shotCalPoint').disabled")
   box=im.bounding_box()
   im.click(position={'x':x*box['width']/351,'y':y*box['height']/541})
 set_refs([(100,400),(100,200),(170,300)])
 media.locator('#shotCalStage').click()
 assert '첫 표본 확보' in media.locator('#shotCalSaved').inner_text()
 assert media.evaluate("Object.keys(localStorage).filter(k=>k.startsWith('ted-shot-calibration-v1:')).length")==0
 media.evaluate("""()=>{
  window.r18second={no:1,name:'sample-b'};
  window.r18r2={status:'ok',shots:[{teePosition:[5000,5000],position:[5180,5000]},{position:[5100,5080]}]};
  renderUncalibratedShotMap(window.r18second,window.r18r2,document.getElementById('holeMapBody'));
 }""")
 media.locator('#shotCalTee').select_option('black')
 media.locator('#holeMapBody summary').first.click()
 set_refs([(100,400),(100,220),(180,300)])
 media.locator('#shotCalSave').click()
 media.wait_for_function("document.getElementById('holeMapStatus').textContent.includes('저장된 근사 보정')")
 assert media.locator('#holeMapBody .shot-map-frame .map-point').count()==3
 assert media.locator('#holeMapBody .shot-map-frame svg').is_visible()
 assert media.locator('#holeMapBody .shot-map-frame svg').get_attribute('hidden') is None
 assert media.evaluate("Object.keys(localStorage).filter(k=>k.startsWith('ted-shot-calibration-v1:')).length")==1
 media.locator('#shotCalTee').select_option('white')
 media.wait_for_function("document.getElementById('holeMapStatus').textContent.includes('미보정')")
 assert media.locator('#holeMapBody .shot-map-frame .map-point').count()==0
 media.locator('#shotCalTee').select_option('black')
 media.wait_for_function("document.getElementById('holeMapStatus').textContent.includes('저장된 근사 보정')")
 assert media.locator('#holeMapBody .shot-map-frame .map-point').count()==3
 assert media.locator('#holeMapBody .shot-map-frame svg').is_visible()
 assert media.locator('#holeMapBody .shot-map-frame svg').get_attribute('hidden') is None
 assert not media_errors,media_errors
 media.close()
 # R7 event switching, query identity and legacy storage isolation.
 monthly=b.new_page(viewport={'width':1360,'height':1000})
 event_requests=[]
 monthly.route('https://ted-monthly-test.invalid/**',lambda r:r.fulfill(status=200,content_type='text/html',body=html))
 def monthly_response(route):
  url=route.request.url
  if '/summary' in url:
   event_requests.append(url)
   data={'ccInfo':[{'tsCode':'456' if '/1354834/' in url else '123',**({'ccNo':'100001080','ccName':'군산 CC - 토너먼트','outCourse':'OUT','inCourse':'IN'} if '/1354834/' in url else {})}],'wtmName':'1월 TED' if '/1354834/' in url else '12월 TED','joinCount':0,'roundCount':0}
  elif '/rank/stroke/' in url: data=[]
  else: data=[]
  route.fulfill(status=200,json={'data':data},headers={'Access-Control-Allow-Origin':'*'})
 monthly.route('https://fairway.golfzon.com/**',monthly_response)
 monthly.goto('https://ted-monthly-test.invalid/')
 monthly.wait_for_function("document.getElementById('mode').textContent.includes('기록 없음')")
 assert monthly.locator('#eventSelect').input_value()=='1354834'
 monthly.locator('#connectionPanel > summary').click()
 assert '수신 확인' in monthly.locator('#connectionRows .connection-stat').first.inner_text()
 assert '빈 응답' in monthly.locator('#connectionRows .connection-stat').nth(1).inner_text()
 assert '미조회' in monthly.locator('#connectionRows .connection-stat').nth(5).inner_text()
 assert '100001080' in monthly.locator('#eventCourseInfo').inner_text()
 assert '남성 블랙티 / 여성 화이트티' in monthly.locator('#eventCourseInfo').inner_text()
 assert monthly.locator('#eventCourseCandidate').is_hidden()
 assert monthly.locator('#officialEventLink').get_attribute('href').endswith('1354834')
 assert monthly.locator('#views').is_hidden()
 monthly.locator('#dataInfoButton').click();assert monthly.locator('#analysisCatalog').is_visible()
 monthly.locator('#seasonEntry').click();assert monthly.locator('#view-season').is_visible();monthly.locator('#seasonLoad').click();monthly.wait_for_function("!document.getElementById('seasonLoad').disabled");assert monthly.locator('#seasonSummary .season-month').count()==2;assert monthly.locator('#seasonPlayer').is_disabled();monthly.locator('#seasonEntry').click();assert monthly.locator('#views').is_hidden()
 assert monthly.locator('#holeShotSelect option[value="7"]').text_content()=='7H'
 monthly.evaluate("localStorage.setItem('ted-golf-1340303-snapshots-v1','legacy-test')")
 monthly.locator('#eventSelect').select_option('1340303')
 monthly.wait_for_url('**/?event=1340303')
 monthly.wait_for_function("document.getElementById('mode').textContent.includes('기록 없음')")
 assert monthly.locator('#eventSelect').input_value()=='1340303'
 assert monthly.locator('#officialEventLink').get_attribute('href').endswith('1340303')
 assert monthly.locator('#holeShotSelect option[value="7"]').text_content()=='7H · 카드만'
 assert monthly.evaluate("localStorage.getItem('ted-golf-1340303-snapshots-v1')")=='legacy-test'
 assert any('/1354834/summary' in u for u in event_requests)
 assert any('/1340303/summary' in u for u in event_requests)
 monthly.close()
 # R12: new-event 18-hole capture is manual-only; no player IDs in export.
 capture=b.new_page(viewport={'width':390,'height':844})
 capture.route('https://capture-test.invalid/**',lambda r:r.fulfill(status=200,content_type='text/html',body=html))
 capture.route('https://fairway.golfzon.com/**',tee_response)
 capture.route('https://i.gzcdn.net/**',lambda r:r.fulfill(status=404))
 capture_requests=[]
 def capture_response(route):
  url=route.request.url
  if '/details/hole-info' in url:
   route.fulfill(status=503,headers={'Access-Control-Allow-Origin':'*'});return
  capture_requests.append(url)
  if '/test-uid-3/' in url:
   h=int(url.split('/')[-2]);shot={'ciCode':100001080,'holeNo':h,'mapLeft':0,'mapTop':0,'mapRight':232,'mapBottom':357,'holeX':6400+h+.5110,'holeY':6000.5040,'teeX':6000.5110,'teeY':6000.5300,'x':6200+h+.5120,'y':6000.5150,'distance':200+h,'remain':200,'shot':'1st','ground':'페어웨이','yardageImage':f'/images/cc/fixture/{h}.jpg'}
   records=[shot]
   if h==3:records.append({**shot,'shot':'2nd','x':6393.5110,'y':6000.5050,'distance':190,'remain':10,'ground':'그린'})
   if h==4:
    shot.update(holeX=6524.5110,remain=320)
    records.append({**shot,'shot':'2nd','x':6404.5110,'y':6000.5100,'distance':200,'remain':120,'ground':'페어웨이'})
    records.append({**shot,'shot':'3rd','x':6514.5110,'y':6000.5050,'distance':110,'remain':10,'ground':'그린'})
   # Consistent map scale: world displacement maps to vertical pixels.
   span=int(shot['holeX'])-int(shot['teeX'])
   for z in records:
    displacement=int(z['x'])-int(z['teeX'])
    y=round(300-260*displacement/span)
    z.update(teeX=int(z['teeX'])+.5110,teeY=6000.5300,holeX=int(z['holeX'])+.5110,holeY=6000.5040,x=int(z['x'])+.5110,y=6000+(500+y)/10000)
   route.fulfill(status=200,headers={'Access-Control-Allow-Origin':'*'},json=records);return
  route.fulfill(status=200,headers={'Access-Control-Allow-Origin':'*'},json=[{'distance':230,'ground':'페어웨이','x':6170,'y':6000,'teeX':6000,'teeY':6000,'userId':'PRIVATE_TEST'}])
 capture.route('https://lobby.golfzon.com/**',capture_response)
 capture.goto('https://capture-test.invalid/?event=1354834&tools=1')
 capture.wait_for_function("document.getElementById('mode').textContent.startsWith('BEST') && !document.getElementById('live').disabled")
 capture.locator('[data-view=personal]').click()
 capture.wait_for_function("document.querySelectorAll('#holeShotRows tbody tr').length===1")
 assert len(capture_requests)==1 and '/record/1/list' in capture_requests[0]
 capture.locator('#calibrationPanel > summary').click()
 capture.locator('#calibrationLoad').click()
 capture.wait_for_function("document.getElementById('calibrationOutput').value.length>0")
 export=json.loads(capture.locator('#calibrationOutput').input_value())
 assert export['eventId']=='1354834' and export['coverage']['shotHoles']==18
 assert export['coverage']['mapHoles']==0 and len(capture_requests)==18
 assert 'PRIVATE_TEST' not in json.dumps(export) and 'test-uid' not in json.dumps(export)
 assert export['rows'][0]['shots'][0]['teePosition']==[6000,6000]
 # R22: a real adapter fixture loads the exact original map automatically after player/hole changes.
 capture.route('https://i.gzcdn.net/images/cc/fixture/**',lambda r:r.fulfill(status=200,headers={'Access-Control-Allow-Origin':'*'},content_type='image/svg+xml',body='<svg xmlns="http://www.w3.org/2000/svg" width="498" height="768" viewBox="0 0 232 357"><rect width="232" height="357" fill="#285b24"/><rect x="79" y="54" width="64" height="255" rx="22" fill="#69ad58"/><ellipse cx="110" cy="40" rx="34" ry="23" fill="#7bbd70"/><ellipse cx="110" cy="177" rx="9" ry="10" fill="#dcd0a9"/></svg>'))
 capture.locator('#player').select_option('2')
 assert capture.locator('#calibrationOutput').input_value()==''
 capture.wait_for_function("document.getElementById('holeMapStatus').textContent.includes('골프존 원본 좌표 적용')")
 assert capture.locator('#holeShotSelect').input_value()=='1'
 assert '201.0m' in capture.locator('#holeShotRows').inner_text()
 assert capture.locator('#holeMapBody .map-point').count()==2
 assert capture.locator('#shotCalTee,#holeShotLoad').count()==0
 capture.locator('#holeShotSelect').select_option('2')
 capture.wait_for_function("document.getElementById('holeMapStatus').textContent.includes('골프존 원본 좌표 적용') && document.querySelector('#holeMapBody img')?.src.endsWith('/2.jpg')")
 assert '202.0m' in capture.locator('#holeShotRows').inner_text()
 assert capture_requests[-1].endswith('/record/2/list')
 capture.locator('#holeShotSelect').select_option('1')
 capture.wait_for_function("document.getElementById('holeMapStatus').textContent.includes('골프존 원본 좌표 적용') && document.querySelector('#holeMapBody img')?.src.endsWith('/1.jpg')")
 assert '201.0m' in capture.locator('#holeShotRows').inner_text()
 assert sum('/test-uid-3/record/1/list' in u for u in capture_requests)==1
 # R21: actual visibility, not merely DOM count. Confirm overlay paints above the image.
 overlay=capture.locator('#holeMapBody .shot-map-frame svg')
 marker=overlay.locator('.map-point circle').first
 for label,width,height in [('mobile',390,844),('desktop',1360,1000)]:
  capture.set_viewport_size({'width':width,'height':height})
  assert overlay.is_visible() and overlay.get_attribute('hidden') is None
  assert marker.is_visible()
  map_box=capture.locator('#holeMapPanel').bounding_box();rows_box=capture.locator('#holeShotRows').bounding_box()
  assert map_box['x']+map_box['width']<=rows_box['x']+1 and abs(map_box['y']-rows_box['y'])<=2,label
  summary_box=capture.locator('#holeShotSummary').bounding_box()
  select_box=capture.locator('#holeShotSelect').bounding_box()
  assert summary_box['y']>=max(map_box['y']+map_box['height'],rows_box['y']+rows_box['height'])-1,label
  assert select_box['y']+select_box['height']<=map_box['y']+1,label
  assert capture.locator('#holeShotPanel > .sectionhead + .hole-shot-layout').count()==1
  assert capture.evaluate('document.documentElement.scrollWidth <= innerWidth'),label
  marker.scroll_into_view_if_needed()
  assert marker.evaluate("e=>{const r=e.getBoundingClientRect();const t=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return r.width>0&&r.height>0&&!!t&&t.closest('svg')===e.closest('svg')}"),label
  capture.locator('#holeMapBody .shot-map-frame').screenshot(path=str(output/('recorded-map-'+label+'.png')))
 # R24: course-first strategy, actual adapter fields, driver carry and selected-hole targets.
 capture.route('https://lobby.golfzon.com/v1/dotcom/nasmo/tournament/103/3',lambda r:r.fulfill(status=200,headers={'Access-Control-Allow-Origin':'*'},json=[{'holeNo':1,'nasmoSeq':9000+i} for i in range(6)]))
 def strategy_nasmo(r):
  i=int(r.request.url.split('/')[-1])-9000
  r.fulfill(status=200,headers={'Access-Control-Allow-Origin':'*'},json={'holeNo':1,'clubType':'DRIVER' if i<3 else 'WOOD','carry':[175,180,185,205,213,220][i],'moviePath':'mock/a.mp4'})
 capture.route('https://lobby.golfzon.com/v1/dotcom/nasmo/900*',strategy_nasmo)
 capture.locator('[data-view=course]').click()
 assert capture.locator('#courseStrategy').is_visible()
 assert capture.locator('#courseReference').get_attribute('open') is None
 capture.locator('#strategyHole').select_option('3')
 capture.wait_for_function("document.getElementById('strategyKpis').textContent.includes('180.0m') && document.querySelectorAll('#strategyLanding [data-plan-step]').length===2")
 assert '드라이버 캐리' in capture.locator('#strategyKpis').inner_text()
 assert capture.locator('#strategyCarry,#strategyClubLoad').count()==0
 assert '페어웨이 내부' in capture.locator('#strategyLanding [data-plan-step="1"]').inner_text()
 assert '그린 내부' in capture.locator('#strategyLanding [data-plan-step="2"]').inner_text()
 assert capture.locator('#strategyMap .strategy-planned-shot').count()==2
 assert capture.locator('#strategyMap .strategy-target-label').count()==2
 assert capture.locator('#strategyMap .strategy-target-marker').first.is_visible()
 capture.locator('#strategyMap .strategy-planned-shot').first.wait_for(state='visible')
 capture.locator('#strategyHole').select_option('4')
 capture.wait_for_function("document.querySelector('#strategyMap img')?.src.endsWith('/4.jpg') && document.querySelectorAll('#strategyLanding [data-plan-step]').length===3")
 assert '서드샷' in capture.locator('#strategyLanding [data-plan-step="3"]').inner_text()
 assert capture.locator('#strategyMap .strategy-planned-shot[data-step="3"]').count()==1
 capture.locator('#strategyMap .strategy-planned-shot[data-step="3"]').wait_for(state='visible')
 # R27: reference grid is independent of browser image CORS; exact map and pin only.
 capture.evaluate('''() => {
  const shots=strategyView.shots.shots,g=Extras.recordedShotGeometry(shots,mediaSource.courseId,4),t=strategyView.terrain;
  const bytes=t.candidates.flatMap(p=>{const x=Math.round(p.x*232/351-.5),y=Math.round(p.y*357/541-.5);return [x,y&255,(y>>8)|(p.kind==='green'?2:0),Math.min(255,Math.floor(p.margin/t.scale*2))]});
  TED_TERRAIN_REFERENCE[g.image]={hole:4,pin:[g.cup.x,g.cup.y],scale:t.scale,encoding:'xykm-v1',data:btoa(String.fromCharCode(...bytes))};
 }''')
 capture.locator('#strategyHole').select_option('3')
 capture.wait_for_function("document.querySelector('#strategyMap img')?.src.endsWith('/3.jpg') && document.querySelectorAll('#strategyLanding [data-plan-step]').length===2")
 capture.route('https://i.gzcdn.net/images/cc/fixture/4.jpg',lambda r:r.fulfill(status=200,content_type='image/svg+xml',body='<svg xmlns="http://www.w3.org/2000/svg" width="498" height="768"><rect width="498" height="768" fill="#285b24"/></svg>'))
 capture.locator('#strategyHole').select_option('4')
 capture.wait_for_function("strategyView?.terrainState==='reference' && document.querySelectorAll('#strategyLanding [data-plan-step]').length===3")
 capture.locator('#strategyMap .strategy-target-marker').first.wait_for(state='visible')
 assert capture.locator('#strategyMap .strategy-target-label').count()==3
 capture.locator('#strategyHole').select_option('1')
 capture.wait_for_function("document.querySelector('#strategyMap img')?.src.endsWith('/1.jpg') && document.querySelectorAll('#strategyLanding [data-plan-step]').length>=2")
 assert capture.locator('#strategyMap .strategy-planned-shot').count()>=2
 capture.locator('#strategyHole').select_option('3')
 capture.wait_for_function("document.querySelector('#strategyMap img')?.src.endsWith('/3.jpg') && document.querySelectorAll('#strategyLanding [data-plan-step]').length===2")
 assert '18/18홀 동일' in capture.locator('#strategyGreen').inner_text()
 assert '경사' in capture.locator('#strategySlope').inner_text()
 assert capture.locator('#strategyWind,#strategyWindNote').count()==0
 assert capture.locator('#strategyMap svg').is_visible()
 for width in [390,1360]:
  capture.set_viewport_size({'width':width,'height':844})
  assert capture.evaluate('document.documentElement.scrollWidth<=innerWidth')
  capture.locator('#courseStrategy').screenshot(path=str(output/f'course-strategy-{width}.png'))
 capture.close()
 b.close()


