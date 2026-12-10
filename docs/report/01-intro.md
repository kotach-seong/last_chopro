# 1. 서비스 소개

## 1.1 주제와 해결할 문제

**JBNU 빈강**은 전북대학교 전주캠퍼스에서 **지금 비어 있는 강의실**을 지도에서 찾아 주는 웹서비스입니다.

| 구분 | 내용 |
|---|---|
| 사용자 | 공부·조별 과제·동아리 활동을 할 빈 강의실이 필요한 전북대 학생 |
| 문제 1 | 빈 강의실을 찾으려면 건물을 직접 돌아다니며 문을 열어 봐야 함. 비어 있어도 **언제까지** 비는지 모름 |
| 문제 2 | 학교 시간표(수강편람)는 과목 기준 PDF라 "이 강의실이 언제 비는지"를 강의실 기준으로 볼 수 없음 |
| 문제 3 | 동아리 모임·특강처럼 시간표에 없는 사용은 어디에도 공유되지 않아, 비어 있다고 생각하고 갔다가 헛걸음함 |
| 해결 | 공식 수강편람 PDF(2026-2학기)를 강의실별 시간표로 변환해 **지금 상태·빈 시간**을 계산하고, 학생이 **비정기 사용을 등록**해 다른 학생에게 "사용 중"으로 보여 줌 |

## 1.2 구현 범위

| 기능 | 내용 | 로그인 |
|---|---|---|
| 첫 화면 | 서비스 소개, 실제 캠퍼스 모양의 3D 섬(드래그로 회전), 지금 빈 강의실 수, 로그인·회원가입 | 불필요 |
| 회원가입·로그인·로그아웃 | Firebase Authentication 이메일·비밀번호. 닉네임은 프로필에 저장 | — |
| 지도에서 강의실 확인 | 건물 클릭·검색 → 층별 강의실과 지금 상태(비어 있음 ~까지 / 수업 중 / 학생 사용 중), 강의실별 오늘 시간표 | 필요 |
| 빈 강의실 찾기 | 날짜·시작 시각·필요한 시간·건물 조건, 정렬 3가지 | 필요 |
| 즐겨찾기 | 강의실 ☆ 저장, "내 강의실"에서 지금 상태 모아 보기 | 필요 |
| 비정기 사용 등록 | 등록·조회·수정·취소(보관)·일찍 끝내기. 다른 사용자에게도 표시 | 필요 |
| 낮·야간 모드 | 화면 색 전환, 브라우저에 기억 | 필요 |

**CRUD 대상**: 비정기 사용 등록(등록·조회·수정·취소), 즐겨찾기(추가·조회·삭제). 모두 Firestore에 저장되어 새로고침·재로그인 후에도 유지됩니다.

**서비스 규칙**: 사용 등록은 정규 수업·다른 등록과 시간이 겹치면 거절, 30분 단위 최대 4시간, 2주 앞까지, 1인 예정 5건까지. 상태(예정·진행 중·종료·취소됨)에 따라 수정·취소 허용 여부가 다름. 취소는 삭제하지 않고 보관(soft delete).

## 1.3 배포와 실행 환경

| 항목 | 내용 |
|---|---|
| 배포 주소 | **http://s.jedutools.io:23095** (JCloud, Ubuntu 24.04 + nginx) |
| 저장소 | https://github.com/kotach-seong/last_chopro |
| 기술 | TypeScript, React 19, Vite 8, MapLibre GL, Firebase Authentication, Cloud Firestore, Vitest, GitHub Actions |
| 별도 백엔드 | 없음 (브라우저 ⇄ Firebase 직접 통신, 권한은 Security Rules가 보장) |

## 1.4 제한사항

- **시간표 정확도**: 학기 초 공식 PDF 기준이라 학기 중 시간표 변경·휴강·보강·시험·행사는 반영되지 않습니다. 강의실이 여러 개인 수업은 시간별 강의실이 PDF에 없어 모든 시간에 모두 사용 중으로 봅니다.
- **지도 연결**: 시간표 건물 63곳 중 51곳(수업 기준 94.8%)만 지도(OpenStreetMap) 건물과 연결되었습니다. 지도에 없는 건물(미술관, 의과대학 일부 등)의 강의실은 검색 결과에 나오지 않습니다.
- **http 배포**: JCloud 주소가 https가 아니어서 브라우저가 위치 정보를 막습니다. "가까운 순" 정렬은 배포 주소에서는 실패 안내만 표시합니다.
- **동시 등록**: 시간 겹침 검사는 앱에서 하므로, 두 사람이 같은 시간을 거의 동시에 등록하면 둘 다 저장될 수 있습니다 (Security Rules는 다른 문서를 조회해 겹침을 검사할 수 없음).
- **비공식 프로젝트**: 학교 공식 예약 시스템이 아니며, 학교 로고·공식 표장을 쓰지 않습니다.

# 2. 화면·데이터 설계

## 2.1 서비스 구성도

```mermaid
flowchart LR
  subgraph JCloud["JCloud 인스턴스 (nginx)"]
    dist["빌드 결과 dist/<br/>index.html, JS, CSS<br/>+ 강의실 시간표 JSON"]
  end
  subgraph Browser["사용자 브라우저"]
    ui["React 화면"]
    svc["처리 규칙<br/>(서비스·검사·계산)"]
    repo["데이터 접근<br/>(Repository)"]
    ui --> svc --> repo
  end
  subgraph Firebase["Firebase (jbnu-cho)"]
    auth["Authentication<br/>이메일·비밀번호"]
    fs["Cloud Firestore<br/>+ Security Rules"]
  end
  tiles["OpenFreeMap<br/>지도 타일"]
  dist -- "HTTP로 내려받음" --> Browser
  repo -- "로그인·상태 구독" --> auth
  repo -- "읽기·쓰기·실시간 구독" --> fs
  ui -- "지도 타일" --> tiles
```

- 시간표는 공개 자료이고 학기 중 바뀌지 않으므로 Firestore에 두지 않고 빌드 결과에 JSON으로 포함했습니다. 수강편람 PDF → JSON 변환은 개발자 PC에서 `npm run timetable`로 합니다.
- 사용자별 데이터(즐겨찾기, 사용 등록)만 Firestore에 저장합니다.

## 2.2 주요 화면 흐름

```mermaid
flowchart TD
  start(["배포 주소 접속"]) --> check{"로그인 상태?"}
  check -- "확인 중" --> blank["빈 화면 (깜빡임 방지)"]
  check -- "로그아웃" --> landing["첫 화면<br/>캠퍼스 섬 · 빈 강의실 수"]
  landing --> dialog["로그인 / 회원가입 창"]
  dialog -- "입력 오류·로그인 실패" --> dialog
  dialog -- "성공" --> map
  check -- "로그인" --> map["지도 화면"]
  map --> building["건물 상세 (층별 강의실·상태)"]
  map --> finder["빈 강의실 찾기"]
  finder -- "결과 선택" --> building
  building -- "← 찾기 결과 (조건 유지)" --> finder
  building --> room["강의실 오늘 시간표"]
  room --> star["☆ 즐겨찾기"]
  room --> reserve["+ 사용 등록 창"]
  map --> menu["닉네임 메뉴"]
  menu --> favs["★ 내 강의실"]
  menu --> mine["📅 내 사용 등록<br/>수정·취소·일찍 끝내기"]
  menu --> theme["낮·야간 모드"]
  menu -- "로그아웃" --> landing
```

| 화면 | 역할 | 주요 컴포넌트 |
|---|---|---|
| 첫 화면 | 서비스 소개, 로그인 진입 | `Landing`, `CampusIsland`, `AuthDialog` |
| 지도 화면 | 캠퍼스 지도, 위쪽 바(검색·찾기·메뉴) | `App`(`MainApp`), `CampusMap`, `SearchBox`, `AuthArea` |
| 건물 상세 | 층별 강의실·상태, 전체/빈 강의실만, 시간표 | `RoomPanel` |
| 빈 강의실 찾기 | 조건 입력, 정렬, 결과 | `FinderPanel` |
| 사용 등록 | 등록·수정 입력, 겹치는 수업 표시 | `ReservationDialog` |
| 내 사용 등록 / 내 강의실 | 관리, 지난 기록 | `MyReservationsPanel`, `FavoritesPanel` |

PC에서는 건물 상세가 지도 오른쪽에, 휴대폰(720px 이하)에서는 지도 아래 시트로 열립니다.

## 2.3 Firebase 데이터 구조

```mermaid
erDiagram
  AUTH_USER ||--o{ FAVORITE : "users/{uid}/favorites"
  AUTH_USER ||--o{ RESERVATION : "ownerId"
  AUTH_USER {
    string uid "Authentication"
    string email
    string displayName "닉네임"
  }
  FAVORITE {
    string roomId "문서 id와 같음"
    string addedAt "ISO 시각"
  }
  RESERVATION {
    string id "문서 id와 같음"
    string ownerId "작성자 uid"
    string ownerNickname
    string roomId "시간표 강의실 id"
    string kind "club, lecture, study, etc"
    string title "2~30자"
    string date "YYYY-MM-DD"
    int start "30분 칸, 0 = 08:00"
    int end "최대 32 = 24:00"
    string createdAt
    string updatedAt
    string cancelledAt "있으면 취소됨"
  }
```

| 컬렉션 경로 | 내용 | 설계 이유 |
|---|---|---|
| `users/{uid}/favorites/{roomId}` | 즐겨찾기 강의실 | 사용자 아래 하위 컬렉션이라 "본인만" 규칙이 경로로 표현됨. 문서 id를 강의실 id로 두어 같은 강의실 중복 저장이 구조적으로 불가능 |
| `reservations/{id}` | 비정기 사용 등록 | 모든 학생 화면에 "사용 중"으로 보여야 하므로 한 컬렉션에 모음. 작성자는 `ownerId`로 연결 |

- 사용 등록의 **상태(예정·진행 중·종료)는 저장하지 않고** 날짜·시각과 `cancelledAt`으로 그때그때 계산합니다. 끝 시각이 지나면 별도 작업 없이 자동으로 "종료"가 됩니다.
- 시각을 30분 칸 번호(정수)로 저장해 겹침 검사가 단순한 정수 비교가 되고, Rules에서도 범위를 검사할 수 있습니다.

## 2.4 접근 권한

| 데이터 | 비로그인 | 본인 | 다른 로그인 사용자 |
|---|---|---|---|
| 계정 (Authentication) | 가입·로그인만 | 본인 프로필 | 접근 불가 |
| 즐겨찾기 | 거절 | 읽기·추가·삭제 | **거절** (읽기도 불가) |
| 사용 등록 읽기 | 거절 | 허용 | 허용 (화면에 "사용 중" 표시용) |
| 사용 등록 만들기 | 거절 | `ownerId`가 본인일 때만 | 남의 이름으로 만들기 **거절** |
| 사용 등록 고치기·취소 | 거절 | 취소되지 않은 본인 것만 | **거절** |
| 사용 등록 지우기 | 거절 | **거절** (soft delete) | 거절 |

**Security Rules 핵심 부분** (전체: 저장소의 `firestore.rules`)

```
match /users/{uid}/favorites/{roomId} {
  allow read, delete: if isUser(uid);
  allow create: if isUser(uid)
    && request.resource.data.keys().hasOnly(['roomId', 'addedAt'])
    && request.resource.data.roomId == roomId;
}

match /reservations/{id} {
  allow read: if signedIn();
  allow create: if signedIn()
    && request.resource.data.ownerId == request.auth.uid     // 본인 이름으로만
    && !('cancelledAt' in request.resource.data)
    && validReservation(request.resource.data);
  allow update: if signedIn()
    && resource.data.ownerId == request.auth.uid              // 본인 것만
    && !('cancelledAt' in resource.data)                      // 취소된 등록은 수정 불가
    && request.resource.data.ownerId == resource.data.ownerId // 주인 바꾸기 불가
    && request.resource.data.createdAt == resource.data.createdAt
    && validReservation(request.resource.data);
  allow delete: if false;                                     // 지우지 않고 보관
}

function validReservation(d) {   // 앱의 검사 규칙과 같은 범위
  return d.kind in ['club', 'lecture', 'study', 'etc']
    && d.title.size() >= 2 && d.title.size() <= 30
    && d.start >= 0 && d.end <= 32 && d.start < d.end && d.end - d.start <= 8
    && d.date.matches('^[0-9]{4}-[0-9]{2}-[0-9]{2}$') && ...;
}
```

**soft delete를 택한 이유**: 사용 등록은 다른 학생에게 "이 시간에 사용 중"으로 보였던 정보입니다. 지워 버리면 누가 강의실을 잡았다가 풀었는지 기록이 사라져, 자리를 맡아 두고 취소하는 행동을 확인할 수 없습니다. 그래서 취소는 `cancelledAt`을 기록하는 수정으로 처리하고, Rules에서 삭제를 막아 앱을 거치지 않는 요청으로도 기록을 지울 수 없게 했습니다. 즐겨찾기는 본인만 보는 개인 설정이라 실제로 삭제합니다.

**Rules로 막지 못하는 규칙**: 정규 수업·다른 등록과의 시간 겹침, 1인 5건, 2주 앞까지, 즐겨찾기 20곳은 다른 문서를 조회하거나 현재 시각을 비교해야 해서 앱의 검사 규칙(3.6 Chain of Responsibility)에서만 검사합니다. 서버 함수(Cloud Functions)를 쓰면 막을 수 있지만, 무료 요금제에서 쓸 수 없어 알려진 한계로 남겼습니다.
