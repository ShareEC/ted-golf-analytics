# TED Golf Analytics v0.5

독립적으로 작성한 정적 웹 MVP. 기본은 가상 데이터. 원본 사이트와 공식 골프존 서비스는 별개입니다.

## 실행
- 로컬에서 index.html 열기 또는 `python -m http.server 8000` 후 http://localhost:8000/ 접속.
- 승인된 정규화 JSON은 `sample.json` 및 `SPEC.md` 참고. 기록은 브라우저 메모리에서만 분석하며 서버로 업로드하지 않습니다.
- 실제 대회 조회 버튼은 이용 권한 및 참가자 동의 확인 후 실행. API 응답 구조 및 CORS는 아직 검증하지 않았습니다. 임시 별칭은 조회마다 달라질 수 있으며 순위로 식별될 수 있습니다. 원본 ID는 보존하지 않으며 닉네임은 별도 권한 확인 선택 시 브라우저 메모리에만 표시합니다. 100명 호출 상한, 동시 요청 3개, 수동 조회만 제공. 공개 배포 전 실검증 및 이용 권한 확인 필수.

## GitHub Pages 배포
1. 새 저장소 `ted-golf-analytics` 생성 (공개 가능 자료만 포함). 기존 제3자 저장소는 수정하지 않습니다.
2. 압축 파일의 폴더 내부 파일을 저장소 루트에 업로드. index.html이 루트에 있어야 합니다.
3. Settings > Pages > Build and deployment > Deploy from a branch > main / (root) > Save.
4. Pages에서 발급한 주소 접속 후 DEMO 확인. 실제 API 검증 이후 라이브 활성화를 검토.

CLI (새 저장소 생성 후 실제 계정 주소로 교체):
```
git init
git add .
git commit -m "Initial analytics MVP"
git branch -M main
git remote add origin https://github.com/YOUR_ACCOUNT/ted-golf-analytics.git
git push -u origin main
```

## 테스트
`node test.js` (Node.js 필요). 37개 계산·검증 assertion 통과. `python test_browser.py`는 Chromium 및 Playwright가 필요하며 DEMO·모의 API·실패 복구·390px 가로 넘침을 검증합니다. 실제 API/CORS는 미검증.

## 범위
- 구현: 베스트 라운드 스코어, 퍼팅, Par별 분석, 홀 난이도, Heatmap, 백분위, 레이더, 분석상, 라이벌 비교, 드림 라운드, 퍼팅 절감 가정, 사용자 제공 이력 성장 분석.
- 조건부: 스크램블링/버디 전환은 GIR 근사 검증 후 표시. 전체 라운드 API 미확인. 좌표 및 Strokes Gained 미구현.
- 외부 라이브러리 없음. 자동 수집/로그인 우회/비공개 엔드포인트 추측 없음. GitHub 공개 저장소에는 실제 참가자 데이터, HAR, 인증정보를 포함하지 마세요. GitHub Pages의 noindex는 접근 제어가 아닙니다.

출처: 기존 사이트 https://mumbleberry1.github.io/ted-championships-2026/ 및 공개 저장소 https://github.com/mumbleberry1/ted-championships-2026 (API 경로·필드 참고). 코드 독립 구현. GitHub 배포 문서: https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site

## v0.2 추가
- 8가지 강점형 캐릭터(백분위 65 이상; 동률은 정의 순서), 18홀 가상 매치플레이, 연속 파 이하·버디 이하 및 보기 직후 회복률, 드림 라운드 공동 기여자, 개인 18홀 카드 및 공략 후보.
- 전체 라운드 ID 확보 및 이력 기반 분석은 보류. 이력 탭은 승인된 이력 JSON이 있는 경우에만 표시.
- 라이브 조회는 수동 요청이며 자동 반복/스케줄 수집 없음. 실서비스 요청은 DNS 제한으로 검증되지 않았음.
- 권한 확인 체크박스는 법적 동의나 접근제어를 대체하지 않습니다. 실제 운영 배포 전 이용 권한 확인.

## v0.3 추가
- 선수 카드: 선택 선수의 비교 라운드 지표 및 캐릭터, 달성 수, 표본 순위. PNG 저장은 브라우저 Canvas에서 수행하며 실제 데이터인 경우 권한 확인 메시지를 표시합니다. 서버 전송 없음.
- 도전과제 10개: 단일 라운드 기준, 미확인 값 제외, 달성/미달성/미확인 분리.
- 베스트 파트너: 각 홀 두 선수의 최저 상대타수 합산. 동률 파트너 표시, 홀별 기여 비교.
- 플레이 스타일 유사도: 6개 능력치 백분위 RMS 거리. 공통 6개 값과 각 지표의 유효 선수 3명 이상 필요.
- 전체 라운드 ID 추가 확보는 이번 개발 범위에서 제외. 실제 API/CORS 미검증 상태 유지.

## v0.4
실제 참가자 조회 메뉴를 기본 펼침으로 변경. 권한 확인 및 닉네임 표시 확인 후 조회 버튼을 누르세요. 데모는 실제 정보가 아닙니다. 첫 번째 코스 기준이며 실제 API 응답은 DNS 제한으로 미검증. 모의 응답 테스트만 통과. Par별 챔피언, 동일 인원 지그재그 팀 가상 Best Ball, 스코어 차이 기준 라이벌, 자동 브리핑 추가. 홀수 인원은 마지막 순위 한 명 제외(임시 규칙). 실제 기록 갱신 타임라인은 미구현.

## v0.5 — 대회 중심 UX (최신)
- 첫 화면은 미연결 상태입니다. 가상 데이터를 자동 표시하지 않습니다. 데이터 이용/닉네임 표시 권한 확인 후 실제 대회 불러오기, 또는 가상 데이터 체험을 선택합니다.
- 대회 현황, 내 기록, 라이벌·파트너, 팀 경쟁, 코스 분석, 데이터 안내로 화면을 분리했습니다. 선택 선수는 메뉴를 전환해도 유지됩니다.
- 순위 API 수신 즉시 참가자 목록 및 검색을 제공합니다. 스코어카드 일부/전부 실패 시 상세 분석은 검증된 선수만 표시하고, 실제 순위는 유지합니다. 새 조회 시 이전 분석을 지워 데이터 혼동을 방지합니다.
- 권한 선택은 현재 페이지에만 적용됩니다. 사용자 번호/라운드 번호를 영구 저장하지 않으며 순위 데이터도 브라우저 메모리에서만 처리합니다. 실제 공개 및 재가공 권한을 별도로 확인하세요.
- GitHub Pages: 새 저장소 `ted-golf-analytics`에 ZIP 내부 파일을 루트에 업로드 → Settings → Pages → Deploy from a branch → main / (root). 원본 저장소는 수정하지 않습니다. HTTPS 주소에서 실제 조회 검증 후 공유하세요.
- 단일 HTML은 로컬 검토용입니다. `file://`의 Origin 정책이 다를 수 있으므로 실제 데이터 검증은 HTTPS 환경을 우선합니다. 단일 HTML 내 문서 링크는 별도 파일이 필요합니다.
- 검증: `node test.js`, `python test_browser.py` (Python Playwright 및 `/usr/bin/chromium` 필요). 실제 서버는 환경 DNS 제한으로 검증되지 않았습니다. 테스트 서버는 모의 데이터입니다.
