# 전북대 빈 강의실 안내

전북대학교 수강편람 시간표를 바탕으로 지금 비어 있는 강의실을 알려주는 웹서비스입니다. 학기 Term Project로 만드는 비공식 학생 프로젝트입니다.

- 개발 계획: [docs/PLAN.md](docs/PLAN.md)
- 과제 요건과 진행 상황: [AGENTS.md](AGENTS.md)

## 실행

Node.js 24 이상이 필요합니다.

```bash
npm install
npm run dev      # 개발 서버 (http://localhost:5173)
npm test         # 자동화 테스트
npm run build    # 배포용 빌드 → dist/
```

## 로그인 (현재 로컬 모드)

이메일·비밀번호로 회원가입·로그인·로그아웃할 수 있습니다. 지금은 Firebase를 연결하기 전이라 **로컬 모드**로 동작합니다.

- 계정과 로그인 상태는 이 PC 브라우저의 localStorage에만 저장됩니다. 다른 PC·브라우저와 공유되지 않고, 브라우저 데이터를 지우면 사라집니다.
- 비밀번호는 그대로 저장하지 않고 salt를 붙인 SHA-256 해시만 저장합니다.
- 비밀번호 6자 이상, 닉네임 2~12자. 오류 코드는 Firebase Authentication과 같은 이름(`auth/...`)을 씁니다.
- Firebase로 바꿀 때는 같은 `AuthService` 약속을 지키는 구현을 만들고 `src/auth/index.ts`에서 바꿔 끼웁니다.

## 즐겨찾기 (로그인 필요)

- 건물 패널에서 강의실 줄 오른쪽 ☆를 누르면 즐겨찾기에 들어가고 노란 ★로 바뀝니다. 다시 누르면 빠집니다.
- 헤더 오른쪽 닉네임을 누르면 메뉴가 열립니다. 메뉴의 **★ 내 강의실**에서 즐겨찾기한 강의실이 지금 비었는지 한 번에 보고, 누르면 그 건물의 강의실로 이동합니다.
- 규칙: 로그인한 사용자만, 본인 목록만 바꿀 수 있음 / 시간표에 있는 강의실만 / 1인 최대 20곳 / 같은 강의실은 한 번만.
- 저장이 끝난 뒤에만 별 색이 바뀝니다. 실패하면 별은 그대로이고 패널 위에 이유가 표시됩니다.
- 로컬 모드에서는 localStorage `jbnu-classroom.favorites`에 `{ 사용자 uid: [{ roomId, addedAt }] }` 형태로 저장됩니다. Firebase로 바꿀 때는 `FavoriteRepository` 구현만 새로 만들어 `src/favorites/index.ts`에서 바꿔 끼웁니다.

## 시간표 데이터 만들기

강의실 시간표는 전북대 공식 수강편람 시간표 PDF에서 변환합니다. PDF와 검수 보고서는 저장소에 올리지 않습니다.

1. [수강편람 공지](https://www.jbnu.ac.kr/web/Board/215187/detailView.do)에서 학기별 「수업시간표(전공)」「수업시간표(교양)」 PDF를 받습니다.
2. `data-raw/<학기>/major.pdf`, `data-raw/<학기>/liberal.pdf` 로 저장합니다. (예: `data-raw/2026-2/`)
3. `npm run timetable -- 2026-2` 를 실행합니다.
   - 결과: `src/data/timetable.json` (강의실별 수업 시간)
   - 검수 보고서: `data-raw/<학기>/report.json` (강의실 없는 수업, 시간 미정 수업, 강의실이 여러 개인 수업 등)

교시 규칙: 한 교시 1시간, A = 앞 30분, B = 뒤 30분. `nA = (8+n):00`, `nB = (8+n):30` (1-A = 09:00).

### 알려진 한계

- 학기 중 시간표 변경·휴강·보강·시험·행사는 반영되지 않습니다.
- 강의실이 여러 개인 수업은 어느 시간이 어느 강의실인지 PDF에 없어서, 모든 시간에 모든 강의실을 사용 중으로 봅니다.
- 시간표의 건물 이름과 지도(OpenStreetMap) 건물 이름은 `src/timetable/buildingLinks.ts`에서 연결합니다. 지도에 없는 일부 건물은 연결되지 않습니다.

## 데이터 출처

- 시간표: 전북대학교 수강편람 수업시간표 PDF
- 지도·캠퍼스 경계·건물: © OpenStreetMap contributors (ODbL), 지도 타일 OpenFreeMap / OpenMapTiles
