# JBNU 빈강 — 전북대 빈 강의실 안내

[![CI](https://github.com/kotach-seong/last_chopro/actions/workflows/ci.yml/badge.svg)](https://github.com/kotach-seong/last_chopro/actions/workflows/ci.yml)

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

### Firebase 설정 (`.env`)

1. [Firebase 콘솔](https://console.firebase.google.com)에서 프로젝트를 만들고 **Authentication → 로그인 방법 → 이메일/비밀번호**를 사용 설정합니다.
2. **Firestore Database**를 만듭니다 (위치 `asia-northeast3`, 프로덕션 모드).
3. 프로젝트 설정 → 내 앱 → 웹 앱(`</>`)을 등록하고 `firebaseConfig` 값을 확인합니다.
4. `.env.example`을 `.env`로 복사해 값을 채웁니다. `.env`는 git에 올라가지 않습니다.
5. [`firestore.rules`](firestore.rules) 내용을 Firebase 콘솔 **Firestore → 규칙** 탭에 붙여 넣고 **게시**합니다. (firebase-tools가 있다면 `firebase deploy --only firestore:rules`)

`.env`가 없거나 값이 비어 있으면 Firebase 없이 **로컬 모드**(이 브라우저에만 저장)로 실행됩니다. GitHub Actions는 이 모드로 테스트·빌드합니다. 어느 계열을 쓸지는 [`src/backend.ts`](src/backend.ts)의 공장(Abstract Factory)이 한 번에 정해서, 로그인과 데이터 저장 위치가 섞이지 않습니다.

### Firebase 데이터 구조와 접근 권한

| 데이터 | 경로 | 주요 필드 | 읽기 | 만들기·고치기 | 지우기 |
|---|---|---|---|---|---|
| 계정 | Firebase Authentication | uid, email, displayName(닉네임) | 본인 | 본인 | — |
| 즐겨찾기 | `users/{uid}/favorites/{roomId}` | roomId, addedAt | 본인만 | 본인만 (만들기만) | 본인만 |
| 사용 등록 | `reservations/{id}` | ownerId, ownerNickname, roomId, kind, title, date, start, end, createdAt, updatedAt, cancelledAt | 로그인한 사용자 모두 | `ownerId`가 본인인 것만, 취소된 등록은 고칠 수 없음 | 아무도 (취소는 `cancelledAt`으로 보관) |

- 사용 등록은 다른 학생에게도 "사용 중"으로 보여야 해서 로그인한 사용자는 모두 읽을 수 있습니다. 비로그인 사용자는 어떤 데이터도 읽을 수 없습니다.
- Rules는 값의 모양도 다시 검사합니다: 종류 4가지 중 하나, 제목 2~30자, 시간 08:00~24:00의 30분 칸, 한 번에 최대 4시간, 날짜 형식.
- Rules로 막지 못해 앱에서만 검사하는 규칙: 정규 수업·다른 등록과 시간 겹침, 1인 예정 5건, 2주 앞까지, 즐겨찾기 20곳. 두 사람이 같은 시간을 거의 동시에 등록하면 둘 다 저장될 수 있습니다.

**권한 점검**: 개발 서버(`npm run dev`)를 연 브라우저 콘솔에서 아래를 실행하면 화면을 거치지 않고 Firestore에 직접 요청해 허용·거절을 표로 보여 줍니다. 로그아웃 상태와, 다른 사람의 사용 등록이 있는 상태에서 다른 계정으로 로그인해 각각 실행합니다. (실행하면 "권한 점검용" 사용 등록이 하나 만들어졌다가 취소됩니다.)

```js
const { runPermissionCheck } = await import('/src/dev/permissionCheck.ts');
console.table(await runPermissionCheck());
```

## 자동 빌드·테스트 (GitHub Actions)

[`.github/workflows/ci.yml`](.github/workflows/ci.yml)이 아래 경우에 자동으로 돕니다.

- 어느 브랜치든 push할 때, `main`으로 가는 Pull Request를 만들거나 고칠 때 (Actions 탭에서 직접 실행도 가능)
- Node.js 24에서 `npm ci` → `npm test` → `npm run build` 순서로 실행하고, 하나라도 실패하면 PR에 빨간 X가 표시됩니다.
- 빌드 결과(`dist/`)는 실행 결과 화면의 Artifacts에 7일간 보관됩니다.

## 첫 화면과 로그인 (Firebase Authentication)

**로그인해야 서비스에 들어갈 수 있습니다.** 처음 접속하면 첫 화면에서 제목 글자가 위에서 하나씩 내려오고, 지금 비어 있는 강의실 수와 로그인·회원가입 버튼이 나타납니다. 로그인하면 지도 화면으로 들어가고, 로그아웃하면 다시 첫 화면으로 돌아갑니다. (운영체제의 "동작 줄이기" 설정을 켜 두면 움직임 없이 바로 표시됩니다.)

이메일·비밀번호로 회원가입·로그인·로그아웃할 수 있습니다. `.env`에 Firebase 설정이 있으면 **Firebase Authentication**을 쓰고(`src/auth/FirebaseAuthService.ts`), 없으면 **로컬 모드**(`src/auth/LocalAuthService.ts`)로 동작합니다. 두 구현은 같은 `AuthService` 약속을 지키고, `src/auth/index.ts`에서 하나를 고릅니다.

- Firebase 모드: 로그인 상태는 Firebase가 브라우저에 보관해 새로고침해도 유지됩니다. 닉네임은 사용자 프로필(displayName)에 저장합니다.
- 로컬 모드: 계정은 이 브라우저의 localStorage에만, 비밀번호는 salt를 붙인 SHA-256 해시로만 저장합니다.
- 비밀번호 6자 이상, 닉네임 2~12자. Firebase 오류 코드(`auth/...`)는 앱의 오류 코드로 바꿔 한국어로 안내합니다. 없는 계정과 틀린 비밀번호는 가입 여부를 알려 주지 않도록 같은 문구로 안내합니다.

## 낮·야간 모드

헤더 닉네임 메뉴의 **🌙 야간 모드로 보기 / ☀️ 낮 모드로 보기**로 바꿉니다. 화면은 검정·흰색 기반이고 지도도 흑백(야간 모드에서는 어두운 바탕)으로 보입니다. 고른 모드는 이 브라우저에 저장되며(localStorage `jbnu-classroom.theme`), 고른 적이 없으면 운영체제의 어두운 모드 설정을 따릅니다. 첫 화면은 항상 검정 바탕입니다.

## 즐겨찾기 (로그인 필요)

- 건물 패널에서 강의실 줄 오른쪽 ☆를 누르면 즐겨찾기에 들어가고 노란 ★로 바뀝니다. 다시 누르면 빠집니다.
- 헤더 오른쪽 닉네임을 누르면 메뉴가 열립니다. 메뉴의 **★ 내 강의실**에서 즐겨찾기한 강의실이 지금 비었는지 한 번에 보고, 누르면 그 건물의 강의실로 이동합니다.
- 규칙: 로그인한 사용자만, 본인 목록만 바꿀 수 있음 / 시간표에 있는 강의실만 / 1인 최대 20곳 / 같은 강의실은 한 번만.
- 저장이 끝난 뒤에만 별 색이 바뀝니다. 실패하면 별은 그대로이고 패널 위에 이유가 표시됩니다.
- 로컬 모드에서는 localStorage `jbnu-classroom.favorites`에 `{ 사용자 uid: [{ roomId, addedAt }] }` 형태로 저장됩니다. Firebase 모드에서는 Firestore `users/{uid}/favorites/{roomId}`에 저장합니다 (`FirestoreFavoriteRepository`). 규칙(`FavoriteService`)과 화면은 두 모드에서 같습니다.

## 빈 강의실 찾기

헤더의 **🔍 빈 강의실 찾기**에서 건물을 하나씩 누르지 않고 조건에 맞는 빈 강의실을 모아 봅니다.

- 조건: 날짜(오늘~14일 뒤), 시작(지금 또는 08:00~23:30), 필요한 시간(30분~4시간 이상), 건물(전체 또는 하나)
- 결과: 시작 시각부터 필요한 시간 이상 이어서 비어 있는 강의실과 "16:00~24:00 비어 있음 (8시간)". 정규 수업과 학생 사용 등록을 모두 반영합니다.
- 정렬: 오래 비는 순 / 가까운 순(브라우저 위치 권한 필요, 건물 중심까지 직선거리) / 이름순. 위치를 못 얻으면 정렬을 바꾸지 않고 이유를 안내합니다.
- 결과를 누르면 그 건물 패널로 가고, **← 찾기 결과**로 돌아오면 조건이 그대로 남아 있습니다.

## 층별 보기

건물 패널의 강의실은 층별로 묶여 "1층 · 3개 중 3개 비어 있음"처럼 보이고, 층 제목을 눌러 접고 펼 수 있습니다.
지도 건물 하나에 시간표 건물이 여러 개인 경우(예: 자연과학대학 1·2·4호관·본관)는 건물 → 층 → 강의실로 묶습니다.
층은 호실 번호로 정합니다: `204`·`130-1` → 앞자리, 예술대학 `1020` → 앞자리, `B11`·`002` → 지하, 그 밖 → 기타.

## 비정기 사용 등록 (로그인 필요)

동아리방 사용, 특강처럼 수강편람 시간표에 없는 강의실 사용을 학생이 직접 등록합니다. 학교 공식 예약이 아니라 "이 시간에 이 강의실을 쓴다"는 안내 정보입니다.

- 등록: 건물 패널에서 강의실을 펼치고 **+ 사용 등록** → 종류(동아리 활동·특강·세미나·스터디·기타), 제목, 날짜, 시작·끝 시각
- 다른 사람에게도 건물 패널에 주황색 **사용 중 · 종류 '제목' ~끝 시각**으로 보이고, 강의실 시간표에 수업과 함께 표시됩니다.
- 관리: 닉네임 메뉴 → **📅 내 사용 등록**에서 수정·취소·일찍 끝내기, 지난 기록 확인

| 규칙 | 내용 |
|---|---|
| 등록 기간 | 지난 시간 불가 (지금 진행 중인 30분 칸부터는 가능), 오늘부터 14일 뒤까지 |
| 시간 | 30분 단위, 08:00~24:00 안, 최대 4시간 |
| 정규 수업 | 겹치면 거절 (겹친 수업 이름 안내) |
| 다른 등록 | 겹치면 거절, 먼저 등록한 사람 우선 (취소된 등록은 무시) |
| 개수 | 한 사람당 예정·진행 중 등록 5건까지 |
| 상태 | 예정: 수정·취소 / 진행 중: 제목·종류·끝 시각 앞당기기·일찍 끝내기만 (취소 불가) / 종료·취소됨: 변경 불가 |

**취소는 지우지 않고 '취소됨'으로 보관합니다(soft delete).** 다른 사람에게 강의실이 사용 중으로 보였던 정보이므로, 누가 언제 잡았다가 풀었는지 기록이 남아야 하기 때문입니다. 끝난 등록도 기록으로 남고, 시각이 지나면 자동으로 '종료'가 됩니다.

Firebase 모드에서는 Firestore `reservations/{id}`, 로컬 모드에서는 localStorage `jbnu-classroom.reservations`에 저장합니다 (필드: `id, ownerId, ownerNickname, roomId, kind, title, date, start, end, createdAt, updatedAt, cancelledAt?`, 시각은 30분 칸 번호 0=08:00).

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
