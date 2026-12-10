# JBNU 빈강 — 전북대 빈 강의실 안내

[![CI](https://github.com/kotach-seong/last_chopro/actions/workflows/ci.yml/badge.svg)](https://github.com/kotach-seong/last_chopro/actions/workflows/ci.yml)

**배포 주소: http://s.jedutools.io:23095** (JCloud)

전북대학교 공식 수강편람 시간표를 바탕으로 **지금 비어 있는 강의실**을 지도에서 알려 주는 웹서비스입니다.
빈 강의실을 찾으려고 건물을 돌아다니거나, 동아리방·스터디 장소를 정할 때 어느 강의실이 언제까지 비는지 알기 어려운 문제를 해결합니다.
초급프로젝트 Term Project로 만든 **비공식 학생 프로젝트**이며, 학교 로고·공식 표장은 쓰지 않습니다.

- 개발 계획: [docs/PLAN.md](docs/PLAN.md)
- 과제 요건·결정 사항·검증 기록: [AGENTS.md](AGENTS.md)

## 목차

1. [주요 기능](#주요-기능)
2. [기능 확인 순서 (채점용)](#기능-확인-순서-채점용)
3. [기술 스택](#기술-스택)
4. [설치·실행·테스트·빌드](#설치실행테스트빌드)
5. [Firebase 설정](#firebase-설정)
6. [JCloud 배포](#jcloud-배포)
7. [자동 빌드·테스트 (GitHub Actions)](#자동-빌드테스트-github-actions)
8. [코드 구조와 디자인 패턴](#코드-구조와-디자인-패턴)
9. [기능 상세와 서비스 규칙](#기능-상세와-서비스-규칙)
10. [시간표 데이터 만들기](#시간표-데이터-만들기)
11. [알려진 한계](#알려진-한계)
12. [데이터 출처와 외부 자료](#데이터-출처와-외부-자료)

## 주요 기능

| 기능 | 설명 | 로그인 |
|---|---|---|
| 첫 화면 | 제목 모션, 캠퍼스 섬 3D 모형(드래그로 회전), 지금 빈 강의실 수, 로그인·회원가입 | 불필요 |
| 지도에서 강의실 확인 | 건물을 누르거나 검색 → 층별 강의실 목록과 지금 상태(비어 있음 ~까지 / 수업 중 / 사용 중), 강의실별 오늘 시간표 | 필요 |
| 빈 강의실 찾기 | 날짜·시작 시각·필요한 시간·건물 조건으로 찾기, 오래 비는 순·가까운 순·이름순 정렬 | 필요 |
| 즐겨찾기 | 강의실 ☆ → "★ 내 강의실"에서 지금 상태를 한 번에 | 필요 |
| 비정기 사용 등록 | 동아리 활동·특강·스터디처럼 시간표에 없는 사용을 등록, 다른 학생에게 "사용 중"으로 표시. 수정·취소(보관)·일찍 끝내기 | 필요 |
| 낮·야간 모드 | 닉네임 메뉴에서 전환, 이 브라우저에 기억 | 필요 |

## 기능 확인 순서 (채점용)

테스트 계정 정보는 저장소에 넣지 않고 **LMS 제출란**에 적습니다. 계정 A·B 두 개로 다른 사용자 권한까지 확인할 수 있습니다.

1. **배포 주소 접속** → 첫 화면 확인 (로그인 전에는 지도·데이터에 들어갈 수 없음)
2. **잘못된 입력**: 빈 칸·틀린 비밀번호로 로그인 → 칸별 이유와 "이메일 또는 비밀번호가 맞지 않습니다" 안내
3. **계정 A 로그인** → 지도에서 건물 클릭(또는 위쪽 검색창에 "공대 7호관") → 층별 강의실과 상태 → 강의실을 눌러 오늘 시간표
4. **즐겨찾기**: 강의실 줄의 ☆ → 노란 ★ → 닉네임 메뉴 **★ 내 강의실**
5. **사용 등록**: 강의실을 펼치고 **+ 사용 등록** → 내일 시간으로 등록 → 강의실이 주황 "사용 중"으로 바뀜
6. **서비스 규칙**: 정규 수업과 겹치는 시간으로 등록 → "정규 수업이 있습니다 (과목 시간)" 거절 / 4시간 넘게 → 거절
7. **취소(보관)**: 닉네임 메뉴 **📅 내 사용 등록** → 취소 → 지우지 않고 "취소됨"으로 지난 기록에 남음
8. **데이터 유지**: 새로고침, 로그아웃 후 다시 로그인 → 즐겨찾기·사용 등록 그대로
9. **계정 B 로그인** → A의 사용 등록이 "사용 중"으로 보이지만 수정·취소 버튼은 없음, A의 즐겨찾기는 안 보임 (저장 단계 거절은 [권한 점검](#권한-점검) 참고)
10. **빈 강의실 찾기**: 위쪽 바의 **빈 강의실 찾기** → 조건 바꾸기 → 결과에서 건물로 이동 → **← 찾기 결과**로 돌아와도 조건 유지

## 기술 스택

| 구분 | 사용 |
|---|---|
| 언어·화면 | TypeScript, React 19, Vite 8 |
| 지도 | MapLibre GL + OpenFreeMap 타일 (API 키 없음) |
| 로그인 | Firebase Authentication (이메일·비밀번호) |
| 데이터 | Cloud Firestore + Security Rules |
| 테스트 | Vitest (146개) |
| CI | GitHub Actions |
| 배포 | JCloud (Ubuntu 24.04 + nginx) |
| 시간표 변환 | pdfjs-dist (개발 도구, 배포에는 포함 안 됨) |

## 설치·실행·테스트·빌드

Node.js 24 이상이 필요합니다.

```bash
npm install          # 패키지 설치
npm run dev          # 개발 서버 → http://localhost:5173
npm test             # 자동화 테스트 (Vitest)
npm run build        # 타입 검사 + 배포용 빌드 → dist/
npm run preview      # 빌드 결과를 로컬에서 확인
```

### 설정 항목 (`.env`)

[`.env.example`](.env.example)을 `.env`로 복사해 Firebase 콘솔의 웹 앱 설정값을 넣습니다. **`.env`는 git에 올라가지 않습니다.**

| 이름 | 내용 | 필수 |
|---|---|---|
| `VITE_FIREBASE_API_KEY` | 웹 API 키 | ✔ |
| `VITE_FIREBASE_AUTH_DOMAIN` | `<프로젝트>.firebaseapp.com` | ✔ |
| `VITE_FIREBASE_PROJECT_ID` | 프로젝트 ID | ✔ |
| `VITE_FIREBASE_STORAGE_BUCKET` | 스토리지 버킷 | |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | 발신자 ID | |
| `VITE_FIREBASE_APP_ID` | 웹 앱 ID | ✔ |

필수 값이 하나라도 없으면 Firebase 없이 **로컬 모드**(이 브라우저의 localStorage에만 저장)로 실행됩니다. 인터넷이나 Firebase 계정 없이 화면과 규칙을 확인할 때 쓰며, GitHub Actions도 이 모드로 테스트·빌드합니다.
Firebase 웹 설정값은 브라우저에 그대로 전달되는 공개 값이고, 데이터 보호는 아래 Security Rules가 맡습니다. 서비스 계정 키나 비밀번호는 쓰지 않습니다.

## Firebase 설정

### 인증 방식

**이메일·비밀번호** (Firebase Authentication). 가입 제한은 없고, 비밀번호 6자 이상·닉네임 2~12자입니다. 닉네임은 사용자 프로필의 `displayName`에 저장합니다.
Firebase 오류 코드(`auth/...`)는 앱의 오류 코드로 바꿔 한국어로 안내하며, 없는 계정과 틀린 비밀번호는 가입 여부가 드러나지 않도록 같은 문구로 안내합니다.

### 재현 방법

1. [Firebase 콘솔](https://console.firebase.google.com)에서 프로젝트를 만듭니다 (무료 Spark 요금제로 충분).
2. **Authentication → 로그인 방법 → 이메일/비밀번호** 사용 설정
3. **Firestore Database** 만들기 (위치 `asia-northeast3`, 프로덕션 모드)
4. **프로젝트 설정 → 내 앱 → 웹 앱(`</>`)** 등록 → `firebaseConfig` 값을 `.env`에
5. [`firestore.rules`](firestore.rules) 내용을 **Firestore → 규칙** 탭에 붙여 넣고 **게시** (firebase-tools가 있으면 `firebase deploy --only firestore:rules`)
6. 배포한다면 **Authentication → 설정 → 승인된 도메인**에 배포 주소의 호스트(예: `s.jedutools.io`)를 추가

### 데이터 구조와 접근 권한

```
Firebase Authentication
└─ 사용자 (uid, email, displayName)

Cloud Firestore
├─ users/{uid}/favorites/{roomId}     즐겨찾기 (문서 id = 강의실 id)
│    roomId, addedAt
└─ reservations/{id}                  비정기 사용 등록 (문서 id = 등록 id)
     id, ownerId → 사용자 uid, ownerNickname, roomId, kind, title,
     date('YYYY-MM-DD'), start, end (30분 칸 번호, 0 = 08:00 · 32 = 24:00),
     createdAt, updatedAt, cancelledAt?
```

| 데이터 | 읽기 | 만들기·고치기 | 지우기 |
|---|---|---|---|
| 즐겨찾기 | 본인만 | 본인만 (만들기만) | 본인만 (개인 설정이라 실제로 지움) |
| 사용 등록 | 로그인한 사용자 모두 | `ownerId`가 본인인 것만. 주인·id·만든 시각은 못 바꿈. **취소된 등록은 고칠 수 없음** | 아무도 못 함 (취소는 `cancelledAt`으로 보관) |
| 그 밖의 경로 | 거절 | 거절 | 거절 |

- 사용 등록은 다른 학생에게도 "사용 중"으로 보여야 해서 로그인한 사용자는 모두 읽습니다. **비로그인 사용자는 어떤 데이터도 읽을 수 없습니다.**
- Rules는 값의 모양도 다시 검사합니다: 종류 4가지 중 하나, 제목 2~30자, 시간 08:00~24:00의 30분 칸, 한 번에 최대 4시간, 날짜 형식, 허용된 필드만.
- 강의실 시간표(수강편람)는 공개 자료라 Firestore에 두지 않고 앱에 포함합니다.

Rules 핵심 부분 ([전체](firestore.rules)):

```
match /users/{uid}/favorites/{roomId} {
  allow read, delete: if isUser(uid);
  allow create: if isUser(uid) && request.resource.data.roomId == roomId && ...;
}
match /reservations/{id} {
  allow read: if signedIn();
  allow create: if signedIn() && request.resource.data.ownerId == request.auth.uid
                && !('cancelledAt' in request.resource.data) && validReservation(request.resource.data);
  allow update: if signedIn() && resource.data.ownerId == request.auth.uid
                && !('cancelledAt' in resource.data)          // 취소된 등록은 수정 불가
                && request.resource.data.ownerId == resource.data.ownerId && ...;
  allow delete: if false;                                       // soft delete
}
```

### 권한 점검

화면은 다른 사람의 등록에 수정 버튼을 보여 주지 않으므로, **저장 단계에서 거절되는지**는 Firestore에 직접 요청해 확인합니다.
개발 서버(`npm run dev`)를 연 브라우저의 개발자 도구 콘솔에서 실행합니다.

```js
const { runPermissionCheck } = await import('/src/dev/permissionCheck.ts');
console.table(await runPermissionCheck());
```

- 로그아웃 상태: 사용 등록 읽기·즐겨찾기 읽기·사용 등록 만들기 → 모두 `permission-denied`
- 계정 B로 로그인(계정 A의 취소 안 된 사용 등록이 있을 때): A의 등록 제목 바꾸기·취소·삭제, A의 즐겨찾기 읽기·추가, A 이름으로 등록 만들기, 4시간 넘는 등록, 취소된 내 등록 다시 고치기, 내 등록 지우기 → 모두 `permission-denied`이고 A의 등록은 그대로. 목록 읽기·내 즐겨찾기 읽기·내 등록 만들기·취소는 허용
- 실행하면 "권한 점검용" 사용 등록이 하나 만들어졌다가 취소된 채 남습니다.

2026-12-10 실행 결과: 비로그인 3개, 계정 B 14개 모두 기대와 일치 ([AGENTS.md 검증 기록](AGENTS.md#10-검증-기록)).

## JCloud 배포

| 항목 | 값 |
|---|---|
| 접속 주소 | http://s.jedutools.io:23095 |
| 서버 | JCloud 인스턴스, Ubuntu 24.04, nginx 1.24 |
| 제공 방식 | `npm run build` 결과(`dist/`)를 `/var/www/jbnu-bingang`에서 80번 포트로 제공 ([`deploy/nginx.conf`](deploy/nginx.conf)) |

JCloud는 인스턴스마다 공인 IP 대신 게이트웨이(`s.jedutools.io`)의 포트로 연결합니다. 내부 IP가 `10.0.3.95`인 인스턴스는 SSH가 `13095`, 웹(80번)이 `23095`로 연결됩니다.

다시 배포할 때는 Git Bash 등에서 (키 경로와 포트는 실행할 때만 넣고 저장소에는 두지 않음):

```bash
JCLOUD_KEY=~/Downloads/<키>.pem JCLOUD_PORT=<SSH 포트> bash deploy/deploy.sh
```

[`deploy/deploy.sh`](deploy/deploy.sh)가 하는 일:

1. `.env` 확인 → `npm test` → `npm run build` (실패하면 멈춤)
2. 서버에 nginx 설치·설정 적용 (`nginx -t`로 설정 검사)
3. 빌드 결과를 새 폴더에 푼 뒤 한 번에 바꿔 끼우고 nginx 다시 읽기 (올리는 도중 반쯤 바뀐 화면이 보이지 않게)
4. 서버에서 HTTP 200 확인

nginx 설정: 없는 경로도 `index.html`을 돌려줘 새로고침해도 404가 나지 않음, `index.html`은 캐시하지 않고 파일 이름에 해시가 붙은 `assets/`는 1년 캐시, gzip 압축.

## 자동 빌드·테스트 (GitHub Actions)

[`.github/workflows/ci.yml`](.github/workflows/ci.yml)이 모든 브랜치 push와 `main`으로 가는 Pull Request마다 실행됩니다 (Actions 탭에서 직접 실행도 가능).

- Node.js 24에서 `npm ci` → `npm test` → `npm run build`. 하나라도 실패하면 PR에 빨간 X가 표시됩니다.
- 빌드 결과(`dist/`)는 실행 결과 화면의 Artifacts에 7일간 보관됩니다.
- `.env`가 없으므로 로컬 모드로 빌드됩니다. 배포용 빌드는 `.env`가 있는 곳에서 `deploy/deploy.sh`로 만듭니다.

개발 과정은 Issue → 브랜치 → PR(본문에 변경 이유·확인 결과, `Closes #번호`) → CI 통과 → 병합 순서로 남겼습니다. 초기 작업(PR #1~#8)의 Issue(#9~#16)는 나중에 소급해 만들고 PR과 연결했습니다.

## 코드 구조와 디자인 패턴

화면 컴포넌트는 입력과 결과 표시만 맡고, 검사·계산·상태 변경은 서비스와 규칙 클래스가, Firebase 읽기·쓰기는 저장소(Repository)가 맡습니다.

```
화면 (React 컴포넌트)          RoomPanel, FinderPanel, ReservationDialog, MyReservationsPanel, AuthDialog …
   │  부름
처리 규칙 (서비스·규칙)        ReservationService ─ rules.ts(Chain) ─ states.ts(State)
   │                           FavoriteService, RoomQueryBuilder, sortStrategies, roomStatus, roomTree
   │  약속(인터페이스)만 앎
데이터 접근 (Repository)       FirestoreReservationRepository / LocalReservationRepository
                               FirestoreFavoriteRepository / LocalFavoriteRepository
                               FirebaseAuthService / LocalAuthService
   ↑ 어느 계열을 쓸지는 backend.ts(Abstract Factory)가 한 번에 정함
```

```
src/
├─ App.tsx, Landing.tsx, CampusMap.tsx, RoomPanel.tsx …   화면
├─ backend.ts, appBackend.ts      저장 계열 공장 (Firebase / 로컬)
├─ firebase.ts, firestoreLive.ts  Firebase 앱·Firestore, 로그인한 동안만 실시간 구독
├─ auth/          로그인 (서비스 2종, 입력 검사, 로그인 창·메뉴)
├─ favorites/     즐겨찾기 (규칙, 저장소 2종, 화면)
├─ reservations/  사용 등록 (검사 규칙 Chain, 상태 State, 서비스, 저장소 2종, 화면)
├─ finder/        빈 강의실 찾기 (검색 조건 Builder, 정렬 Strategy, 찾기)
├─ timetable/     지금 상태·빈 시간 계산, 층별 묶음(Composite), 건물 연결
├─ data/          시간표·건물·캠퍼스 경계 데이터
└─ dev/           권한 점검 스크립트 (배포 빌드에 포함 안 됨)
tools/timetable/  수강편람 PDF → 시간표 JSON 변환기 (Adapter, Template Method)
deploy/           JCloud nginx 설정·배포 스크립트
firestore.rules   Security Rules
```

### 적용한 디자인 패턴 (10종)

| # | 패턴 | 적용 기능 | 위치 |
|---|---|---|---|
| 1 | Adapter | 시간표 PDF 글자 조각 → 줄·단어 | `tools/timetable/pdfText.ts` `readPdfPages`, `groupGlyphs` |
| 2 | Template Method | 전공·교양 PDF 파싱 (순서는 같고 칸 위치만 다름) | `tools/timetable/layouts.ts` `TimetableLayout.parsePage` / `MajorLayout`, `LiberalLayout` |
| 3 | Observer | 로그인 상태·즐겨찾기·사용 등록 변경을 화면에 알림 | `src/auth/*AuthService.ts` `subscribe`, `useAuth`(useSyncExternalStore), `src/firestoreLive.ts` |
| 4 | Repository | 저장 위치(Firestore / localStorage)를 규칙·화면에서 감춤 | `src/favorites/FavoriteRepository.ts`, `src/reservations/ReservationRepository.ts` 와 Firestore 구현 |
| 5 | State | 사용 등록 상태별 허용 동작 (예정·진행 중·종료·취소됨) | `src/reservations/states.ts` `stateOf`, `UpcomingState`, `ActiveState`, `ClosedState` |
| 6 | Chain of Responsibility | 사용 등록 검사 6단계 | `src/reservations/rules.ts` `BasicFieldsRule` → … → `UserLimitRule` |
| 7 | Builder | 빈 강의실 검색 조건 | `src/finder/RoomQuery.ts` `RoomQueryBuilder` |
| 8 | Strategy | 빈 강의실 정렬 | `src/finder/sortStrategies.ts` `longestFreeFirst`, `byRoomName`, `nearestFirst` |
| 9 | Composite | 건물 → 층 → 강의실 묶음과 개수 집계 | `src/timetable/roomTree.ts` `RoomGroup`, `RoomLeaf` |
| 10 | Abstract Factory | 로그인·저장소를 같은 계열로 생성 | `src/backend.ts` `FirebaseBackend`, `LocalBackend`, `chooseBackend` |

패턴별 문제·선택 이유·전후 비교는 보고서와 [AGENTS.md 패턴 적용 기록](AGENTS.md#9-패턴-적용-기록)에 있습니다. "적용 전" 구조(화면 하나가 표시·계산을 모두 하던 `RoomPanel`)는 커밋 `fe539da`에서 볼 수 있습니다.

### 자동화 테스트

`npm test`로 146개를 실행합니다. 주요 대상: 교시·강의실 해석, 지금 상태·빈 시간 계산, 사용 등록 검사 규칙·상태·서비스, 즐겨찾기 규칙, 검색 조건·정렬·층 묶음, 로그인 입력 검사·로컬/Firebase 로그인 서비스(가짜 Firebase API), Firestore 문서 검사·실시간 구독, 저장 계열 선택.

## 기능 상세와 서비스 규칙

### 첫 화면과 로그인

로그인해야 서비스에 들어갈 수 있습니다. 첫 화면에는 제목 모션, 실제 캠퍼스 경계와 건물 위치로 만든 3D 섬(좌·우클릭 드래그·터치·방향키로 회전, WebGL 미지원 시 Canvas), 지금 빈 강의실 수, 로그인·회원가입 버튼이 있습니다. 운영체제의 "동작 줄이기"를 켜면 움직임 없이 표시됩니다.

### 지도와 강의실 상태

지도에서 건물 외곽을 누르거나 위쪽 바의 검색창에 이름을 넣으면(줄임말 지원: "공대 7호관", "중도") 건물 상세가 PC는 오른쪽, 휴대폰은 아래에 열립니다.
강의실은 층별로 묶여 "1층 · 3개 중 3개 비어 있음"처럼 보이고, 전체 / 빈 강의실만 전환할 수 있습니다. 상태 색: 초록 비어 있음, 빨강 수업 중, 주황 학생 사용 중.
지도 건물 하나에 시간표 건물이 여러 개면(예: 자연과학대학) 건물 → 층 → 강의실로 묶습니다. 층은 호실 번호로 정합니다 (`204` → 2층, `B11` → 지하).

### 빈 강의실 찾기

- 조건: 날짜(오늘~14일 뒤), 시작(지금 또는 08:00~23:30), 필요한 시간(30분~4시간 이상), 건물(전체 또는 하나). 지난 시각·14일 초과·24:00 넘김은 검색 전에 거절합니다.
- 결과: 시작 시각부터 필요한 시간 이상 이어서 비는 강의실과 "16:00~24:00 비어 있음 (8시간)". 정규 수업과 학생 사용 등록을 모두 반영합니다.
- 정렬: 오래 비는 순 / 가까운 순(위치 권한 필요) / 이름순. 위치를 못 얻으면 정렬을 바꾸지 않고 이유를 안내합니다.

### 즐겨찾기

로그인한 사용자 본인 목록만, 시간표에 있는 강의실만, 1인 최대 20곳. 저장이 끝난 뒤에만 별 색이 바뀌고, 실패하면 별은 그대로이며 이유를 표시합니다.

### 비정기 사용 등록

동아리방 사용·특강처럼 수강편람에 없는 강의실 사용을 학생이 등록합니다. 학교 공식 예약이 아니라 "이 시간에 이 강의실을 쓴다"는 안내 정보입니다.

| 규칙 | 내용 | 검사 위치 |
|---|---|---|
| 기본 값 | 종류 4가지, 제목 2~30자 | 앱 + Rules |
| 시간 | 30분 단위, 08:00~24:00, 최대 4시간 | 앱 + Rules |
| 등록 기간 | 지난 시간 불가, 오늘부터 14일 뒤까지 | 앱 |
| 정규 수업 | 겹치면 거절 (겹친 수업 이름 안내) | 앱 |
| 다른 등록 | 겹치면 거절, 먼저 등록한 사람 우선 | 앱 |
| 개수 | 한 사람당 예정·진행 중 5건까지 | 앱 |
| 주인 | 본인 등록만 수정·취소 | 앱 + Rules |
| 상태 | 예정: 수정·취소 / 진행 중: 제목·종류·끝 시각 앞당기기·일찍 끝내기만 / 종료·취소됨: 변경 불가 | 앱 (취소됨은 Rules도) |

**취소는 지우지 않고 '취소됨'으로 보관합니다(soft delete).** 다른 사람에게 강의실이 사용 중으로 보였던 정보이므로 누가 언제 잡았다가 풀었는지 기록이 남아야 하기 때문입니다. 끝난 등록도 기록으로 남고, 시각이 지나면 자동으로 '종료'가 됩니다.

### 예외 처리

| 상황 | 화면 안내 |
|---|---|
| 잘못된 입력 | 칸마다 이유 (예: "제목을 2~30자로", "비밀번호는 6자 이상") |
| 로그인 실패 | "이메일 또는 비밀번호가 맞지 않습니다", 시도 과다 시 잠시 후 안내 |
| 로딩 | 로그인 상태 확인 중 빈 화면, 위치 확인 중 표시 |
| 빈 목록 | 즐겨찾기·사용 등록·검색 결과가 없을 때 안내 문구 |
| 저장 실패 | "저장하지 못했습니다" 등. 실패하면 화면 상태를 바꾸지 않음. 인터넷이 끊겨 10초 안에 끝나지 않는 쓰기도 실패로 안내 |
| 권한 없음 | 다른 사람 등록 수정 시도·로그아웃 상태 요청은 앱과 Rules에서 거절 |

## 시간표 데이터 만들기

강의실 시간표는 전북대 공식 수강편람 시간표 PDF에서 변환합니다. PDF와 검수 보고서는 저장소에 올리지 않습니다.

1. [수강편람 공지](https://www.jbnu.ac.kr/web/Board/215187/detailView.do)에서 학기별 「수업시간표(전공)」「수업시간표(교양)」 PDF를 받습니다.
2. `data-raw/<학기>/major.pdf`, `data-raw/<학기>/liberal.pdf`로 저장합니다. (예: `data-raw/2026-2/`)
3. `npm run timetable -- 2026-2`를 실행합니다.
   - 결과: `src/data/timetable.json` (강의실별 수업 시간)
   - 검수 보고서: `data-raw/<학기>/report.json` (강의실 없는 수업, 시간 미정 수업 등)

2026-2학기: 수업 3,936개 → 전주캠퍼스 강의실 606개(건물 63곳), 지도와 연결된 건물 51곳.
교시 규칙: 한 교시 1시간, A = 앞 30분, B = 뒤 30분. `nA = (8+n):00`, `nB = (8+n):30` (1-A = 09:00).

## 알려진 한계

- **시간표**: 학기 중 변경·휴강·보강·시험·행사는 반영되지 않습니다. 강의실이 여러 개인 수업은 어느 시간이 어느 강의실인지 PDF에 없어 모든 시간에 모두 사용 중으로 봅니다. 지도(OpenStreetMap)에 없는 일부 건물(미술관, 의과대학 일부 등)은 연결되지 않습니다.
- **동시 등록**: 시간 겹침·1인 5건·즐겨찾기 20곳은 Rules가 아니라 앱에서만 검사합니다. 두 사람이 같은 시간을 거의 동시에 등록하면 둘 다 저장될 수 있습니다.
- **http 배포**: JCloud 주소가 https가 아니어서 브라우저가 위치 정보를 막습니다. "가까운 순" 정렬은 배포 주소에서 동작하지 않고 실패 안내만 나옵니다. (같은 이유로 `crypto.randomUUID` 대신 `getRandomValues` 기반 `src/randomId.ts`를 씁니다.)
- **번들 크기**: 지도 라이브러리 때문에 JS가 약 2.4 MB(gzip 약 640 kB)라 처음 접속이 느릴 수 있습니다.
- **로컬 모드**: 계정·데이터가 그 브라우저에만 있어 다른 기기와 공유되지 않습니다 (개발·CI용).

## 데이터 출처와 외부 자료

- 시간표: 전북대학교 수강편람 수업시간표 PDF (2026-2학기)
- 지도·캠퍼스 경계·건물: © OpenStreetMap contributors (ODbL), 지도 타일 OpenFreeMap / OpenMapTiles
- 글꼴: Wanted Sans (SIL OFL)
- 주요 라이브러리: React, Vite, MapLibre GL, Firebase JS SDK, pdfjs-dist, Vitest
- 개발 도구: AI 코딩 도구(Claude Code)로 코드 작성을 도왔고, 결정·검증 과정은 [AGENTS.md](AGENTS.md)와 PR 기록에 남겼습니다.
