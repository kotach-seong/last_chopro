# 3. 디자인 패턴 적용

## 3.1 적용 목록

| # | 패턴 | 분류 | 적용 기능 | 소스 위치 (파일 · 클래스/함수) |
|---|---|---|---|---|
| 1 | Adapter | 구조 | 시간표 PDF 글자 조각 → 줄·단어 | `tools/timetable/pdfText.ts` · `readPdfPages`, `groupGlyphs`, `TextLine` |
| 2 | Template Method | 행위 | 전공·교양 PDF 파싱 | `tools/timetable/layouts.ts` · `TimetableLayout.parsePage`, `MajorLayout`, `LiberalLayout` |
| 3 | Observer | 행위 | 로그인 상태·즐겨찾기·사용 등록 변경 알림 | `src/auth/*AuthService.ts` · `subscribe`/`setState`, `src/firestoreLive.ts` · `LiveList`, `src/auth/index.ts` · `useAuth` |
| 4 | Repository | 데이터 접근 | 즐겨찾기·사용 등록 저장 | `src/favorites/FavoriteRepository.ts`, `src/reservations/ReservationRepository.ts` 와 `Firestore…Repository` |
| 5 | State | 행위 | 사용 등록 상태별 허용 동작 | `src/reservations/states.ts` · `ReservationState`, `UpcomingState`, `ActiveState`, `ClosedState`, `stateOf` |
| 6 | Chain of Responsibility | 행위 | 사용 등록 검사 6단계 | `src/reservations/rules.ts` · `ReservationRule`, `BasicFieldsRule` … `UserLimitRule`, `buildReservationRules` |
| 7 | Builder | 생성 | 빈 강의실 검색 조건 | `src/finder/RoomQuery.ts` · `RoomQueryBuilder`, `RoomQuery` |
| 8 | Strategy | 행위 | 빈 강의실 정렬 | `src/finder/sortStrategies.ts` · `SortStrategy`, `longestFreeFirst`, `byRoomName`, `nearestFirst` |
| 9 | Composite | 구조 | 건물 → 층 → 강의실 묶음과 개수 집계 | `src/timetable/roomTree.ts` · `RoomNode`, `RoomLeaf`, `RoomGroup`, `buildRoomTree` |
| 10 | Abstract Factory | 생성 | 로그인·저장소를 같은 계열로 생성 | `src/backend.ts` · `Backend`, `FirebaseBackend`, `LocalBackend`, `chooseBackend` |

같은 패턴을 여러 곳에 쓴 경우(예: Repository를 즐겨찾기와 사용 등록에, Observer를 로그인·즐겨찾기·사용 등록·화면 모드에)는 1종으로 셌습니다.

## 3.2 전체 구조: 적용 전과 후

**적용 전** (커밋 `fe539da`의 `src/RoomPanel.tsx`, 145줄). 첫 버전은 일부러 컴포넌트 하나에 모든 일을 넣었습니다. 시간표 타입 정의, 지금 시각 → 요일·30분 칸 계산, 강의실마다 "지금 수업 중인지·다음 수업이 언제인지" 계산, 화면 그리기가 한 함수에 섞여 있었습니다.

```tsx
// 적용 전: RoomPanel 안에서 직접 계산
const today = (now.getDay() + 6) % 7;
const currentSlot = Math.floor((now.getHours() * 60 + now.getMinutes() - 8 * 60) / 30);
const rows = rooms.map((room) => {
  const todayClasses = room.classes
    .flatMap((c) => c.times.filter(([day]) => day === today).map(([, start, end]) => ({ ...c, start, end })))
    .sort((a, b) => a.start - b.start);
  const current = todayClasses.find((c) => c.start <= currentSlot && currentSlot < c.end);
  ...
```

이 구조로 기능을 더했다면 같은 컴포넌트에 로그인 확인, 사용 등록 입력 검사 6가지, 상태별 버튼 조건, localStorage·Firestore 요청이 모두 들어갔을 것입니다. 문제는 다음과 같습니다.

- "지금 비었는지" 계산을 검색 화면·즐겨찾기 화면·첫 화면에서도 써야 하는데 복사할 수밖에 없음
- 화면을 띄우지 않고는 계산·검사를 테스트할 수 없음
- 저장 위치(localStorage → Firestore)를 바꾸려면 화면 코드를 고쳐야 함

**적용 후**. 화면 / 처리 규칙 / 데이터 접근 세 층으로 나누고, 각 층 안의 변하는 부분에 패턴을 적용했습니다.

```mermaid
flowchart TB
  UI["<b>화면</b> (React 컴포넌트) — 입력과 표시만<br/>RoomPanel · FinderPanel · ReservationDialog · MyReservationsPanel · AuthDialog"]
  Rules["<b>처리 규칙</b> — 검사·계산·상태 변경<br/>ReservationService → rules.ts (Chain of Responsibility) · states.ts (State)<br/>FavoriteService · RoomQueryBuilder (Builder) · sortStrategies (Strategy)<br/>roomTree (Composite) · roomStatus · availability"]
  Data["<b>데이터 접근</b> — Firebase 읽기·쓰기<br/>ReservationRepository · FavoriteRepository (Repository)<br/>AuthService (Observer)"]
  FB[("Firebase<br/>Auth · Firestore")]
  BF["backend.ts<br/>(Abstract Factory)"]
  UI -- "호출" --> Rules
  Rules -- "인터페이스만 앎" --> Data
  Data --> FB
  BF -. "한 계열로 생성" .-> Data
  Data -. "변경 알림 (Observer)" .-> UI
```

| 비교 | 적용 전 | 적용 후 |
|---|---|---|
| "지금 비었는지" 계산 | `RoomPanel` 안 | `roomStatus.ts` 하나를 건물 상세·검색·즐겨찾기·첫 화면이 공유 |
| 입력 검사 | (화면 안에 if 문으로 들어갈 예정) | 규칙 클래스 6개, 화면은 `reservationService.create()`만 호출 |
| 저장 | (화면에서 localStorage 직접 호출 예정) | Repository 인터페이스 뒤에 숨김. Firestore로 바꿀 때 화면·규칙 코드 변경 없음 |
| 테스트 | 화면 없이 불가 | 146개 자동 테스트가 화면 없이 규칙·계산을 검증 |

---

## 3.3 Adapter — 시간표 PDF 읽기

**해결하려던 문제**. 수강편람 PDF는 글자가 한 글자씩 따로 배치되어 있어, pdfjs가 주는 `TextItem`(글자 조각과 변환 행렬)을 그대로 쓰면 "분반 칸", "강의실 칸"을 구분할 수 없습니다. 또 변환 코드 전체가 pdfjs의 자료형에 의존하면 테스트할 때 실제 PDF가 필요합니다.

**선택 이유와 다른 방법과의 차이**. pdfjs의 인터페이스(`getTextContent().items`)를 변환기가 원하는 인터페이스(`TextPage → TextLine → Word`)로 바꾸는 층이 필요했습니다. 변환 코드 곳곳에서 pdfjs 결과를 직접 다루는 방법도 있지만, 그러면 pdfjs 버전이 바뀌거나 다른 PDF 라이브러리로 바꿀 때 모든 파싱 코드를 고쳐야 합니다. Adapter는 이 의존을 한 파일에 가둡니다.

```mermaid
classDiagram
  class Client["TimetableLayout (파싱 코드)"]
  class TextPage {
    page
    lines: TextLine[]
  }
  class TextLine {
    page
    y
    words: Word[]
  }
  class Adapter["pdfText.ts"] {
    +readPdfPages(file) TextPage[]
    +groupGlyphs(page, glyphs) TextLine[]
  }
  class Adaptee["pdfjs-dist"] {
    getDocument()
    getTextContent() TextItem[]
  }
  Client --> TextPage : 사용
  Adapter ..> TextPage : 만듦
  Adapter --> Adaptee : 호출
```

| 참여 요소 | 이 프로젝트 | 역할 |
|---|---|---|
| Target | `TextPage`, `TextLine`, `Word` | 파싱 코드가 기대하는 구조 |
| Adaptee | `pdfjs-dist`의 `TextItem` | 실제 PDF 라이브러리 결과 |
| Adapter | `readPdfPages`, `groupGlyphs` | 좌표가 같은 글자 → 한 줄, 간격 1.5 미만 → 한 단어 |
| Client | `TimetableLayout` | pdfjs를 모르고 `TextLine`만 다룸 |

```ts
// tools/timetable/pdfText.ts — pdfjs 결과를 Glyph로 받아, pdfjs와 무관한 groupGlyphs로 묶음
for (const item of content.items) {
  if (!('str' in item) || !item.str.trim()) continue;
  glyphs.push({ x: item.transform[4], y: item.transform[5], width: item.width, text: item.str.trim() });
}
pages.push({ page, lines: groupGlyphs(page, glyphs) });
```

**적용 전후**. 적용 전에는 파싱 코드가 `item.transform[4]`처럼 pdfjs의 행렬 위치를 직접 읽어야 했습니다. 적용 후 pdfjs를 import하는 파일은 `pdfText.ts` 하나이고, `groupGlyphs`는 순수 함수라 가짜 글자 좌표로 시험할 수 있습니다.

**동작 확인**. `npm run timetable -- 2026-2` 실행 결과 전공 309쪽·교양 86쪽에서 수업 3,936개, 전주캠퍼스 강의실 606개를 추출했습니다. 검수 보고서(`report.json`)로 강의실 없는 수업·시간 미정 수업을 확인했습니다.

**장점과 한계**. PDF 라이브러리 교체 영향이 한 파일로 제한됩니다. 다만 "같은 줄" 판단 기준(`SAME_LINE`, `SAME_WORD_GAP`)은 이 PDF에 맞춘 값이라, 학교가 PDF 양식을 바꾸면 값을 다시 맞춰야 합니다.

---

## 3.4 Template Method — 전공·교양 PDF 파싱

**해결하려던 문제**. 전공 PDF는 수업 하나가 세 줄, 교양 PDF는 한 줄이고 칸 위치(x 좌표)가 다릅니다. 하지만 읽는 **순서**(쪽 제목 읽기 → 본문만 고르기 → 기준 줄 찾기 → 칸별로 읽기 → 수업 하나로 묶기)는 같습니다.

**선택 이유와 다른 방법과의 차이**. 두 PDF용 함수를 따로 만들면 순서가 두 번 복사되고, 한쪽만 고치는 실수가 생깁니다. `if (source === '교양')` 분기를 넣으면 칸마다 분기가 흩어집니다. Template Method는 순서를 상위 클래스에 한 번 쓰고, 다른 부분(칸 위치, 교수·강의실 나누기)만 하위 클래스가 채웁니다. Strategy와 달리 "알고리즘 전체를 바꾸는" 것이 아니라 "정해진 순서 안의 일부 단계"를 바꾸는 경우라 Template Method를 골랐습니다.

```mermaid
classDiagram
  class TimetableLayout {
    <<abstract>>
    +parsePage(page) RawCourse[]  «템플릿 메서드»
    #readProfessorAndRoom()  «hook»
    #findAnchors()
    #read()
    #sectionX*
    #cells*
  }
  class MajorLayout {
    source = '전공'
    cells: 3줄 배치
  }
  class LiberalLayout {
    source = '교양'
    cells: 1줄 배치
    #readProfessorAndRoom() 재정의
  }
  TimetableLayout <|-- MajorLayout
  TimetableLayout <|-- LiberalLayout
```

```ts
// tools/timetable/layouts.ts — 순서는 상위 클래스가 정함
parsePage(page: TextPage): RawCourse[] {
  const group = this.readTitle(page.lines);
  const body = page.lines.filter((l) => l.y < BODY_TOP && l.y > BODY_BOTTOM);
  return this.findAnchors(body).map((anchor) => ({
    section: textIn(anchor, ...this.sectionX),               // 하위 클래스가 정한 칸 위치
    name: this.read(body, anchor, this.cells.name, ''),
    ...this.readProfessorAndRoom(body, anchor),               // hook: 교양 PDF만 재정의
    scheduleText: this.read(body, anchor, this.cells.schedule, ''),
    ...
  }));
}
```

교양 PDF는 담당교수와 강의실 칸이 붙어 있고 둘 다 가운데 정렬이라, 건물 이름이 길면 첫 글자가 교수 칸으로 넘어갑니다. `LiberalLayout`만 hook인 `readProfessorAndRoom`을 재정의해 "전주:" 같은 캠퍼스 이름이 시작하는 위치에서 나눕니다.

**적용 전후**. 하위 클래스에는 칸 위치 값과 hook 하나만 남았고, 읽는 순서는 한 곳에만 있습니다.

**동작 확인**. `tools/timetable/parseRoom.test.ts`(7개)가 강의실 문자열 해석을, 변환 결과 검수 보고서가 파싱 결과를 확인합니다. 칸 경계로만 나누던 때는 건물 이름이 긴 교양 수업에서 "전주:"의 "전"이 교수 이름 끝에 붙고 강의실이 "주:…"로 시작하는 오류가 생겼고, `LiberalLayout`에서 hook을 재정의해 해결했습니다. 전공 PDF는 상위 클래스의 기본 동작을 그대로 씁니다.

**장점과 한계**. 교직·군사학 PDF를 추가할 때 칸 위치만 정한 하위 클래스 하나를 더하면 됩니다. 단, 순서 자체가 다른 양식이 나오면 상속 구조로는 대응하기 어렵습니다.

---

## 3.5 Observer — 로그인 상태와 데이터 변경 전파

**해결하려던 문제**. 로그인·로그아웃이 일어나면 첫 화면 ↔ 지도 화면 전환, 위쪽 바의 닉네임, 즐겨찾기 별, 사용 등록 목록이 **동시에** 바뀌어야 합니다. 또 다른 사용자가 사용 등록을 만들면 내 화면의 강의실 상태도 바뀌어야 합니다.

**선택 이유와 다른 방법과의 차이**. 화면이 주기적으로 상태를 물어보는 방법(polling)은 늦고 낭비가 큽니다. 로그인 함수가 각 화면을 직접 호출하면 서비스가 화면을 알아야 합니다. Observer는 서비스(주체)가 "바뀌었다"고 알리기만 하고, 누가 듣는지는 모릅니다. React 쪽은 `useSyncExternalStore`로 구독해 알림이 오면 다시 그립니다.

```mermaid
classDiagram
  class AuthService {
    <<interface>>
    +getState() AuthState
    +subscribe(listener) unsubscribe
  }
  class FirebaseAuthService {
    -listeners: Set
    -setState(next)
  }
  class LocalAuthService {
    -listeners: Set
    -setState(next)
  }
  class LiveList~T~ {
    로그인 사용자 바뀌면 Firestore 구독을 바꿈
    +subscribe()
    +get(uid)
  }
  class useAuth["useAuth() / useFavorites() / useReservations()"]
  AuthService <|.. FirebaseAuthService
  AuthService <|.. LocalAuthService
  LiveList --> AuthService : 구독 (관찰자)
  useAuth --> AuthService : 구독
  useAuth --> LiveList : 구독
  FirebaseAuthService --> FirebaseSDK : onAuthStateChanged 구독
  LiveList --> Firestore : onSnapshot 구독
```

```ts
// src/auth/FirebaseAuthService.ts — 주체: 바뀌면 모든 구독자에게 알림
subscribe = (listener: () => void): (() => void) => {
  this.listeners.add(listener);
  return () => this.listeners.delete(listener);
};
private setState(next: AuthState): void {
  this.state = next;
  for (const listener of this.listeners) listener();
}

// src/auth/index.ts — 관찰자: React가 구독하고, 알림이 오면 다시 그림
export function useAuth(): AuthState {
  return useSyncExternalStore(authService.subscribe, authService.getState);
}
```

관찰이 두 단계로 이어집니다. `LiveList`는 로그인 상태의 관찰자이면서(사용자가 바뀌면 이전 Firestore 구독을 끊고 새로 구독, 로그아웃하면 목록을 비움), 동시에 화면이 관찰하는 주체입니다.

**적용 전후**. Observer가 없다면 로그인 창이 성공 후 부모 컴포넌트에 콜백을 넘겨 화면 전환·닉네임·즐겨찾기 목록을 각각 갱신시켜야 하고, 로그인 창이 그 화면들을 모두 알아야 합니다. 로그인 기능을 처음 만들 때(PR #4)부터 Observer로 만들어, 지금은 로그아웃 한 번에 첫 화면 전환·목록 비우기·Firestore 구독 해제가 서로 모르는 채로 각자 일어납니다.

**동작 확인**. `firestoreLive.test.ts`(7개): 로그인 전에는 구독하지 않음, 계정이 바뀌면 이전 구독을 끊고 빈 목록부터 시작, 거절되면 빈 목록과 오류 상태. 브라우저에서 계정 A로 등록한 내용이 계정 B 화면에 새로고침 없이 "사용 중"으로 나타남을 확인했습니다.

**장점과 한계**. 화면이 늘어도 서비스 코드는 그대로입니다. 단, 알림 순서를 보장하지 않고, `useSyncExternalStore`가 같은 값이면 같은 배열을 돌려받아야 해서(그렇지 않으면 무한 다시 그리기) 캐시 관리가 필요했습니다.

---

## 3.6 Repository — 저장 위치 감추기

**해결하려던 문제**. 개발 초기에는 Firebase 없이 localStorage에 저장했고, 나중에 Firestore로 바꿔야 했습니다. 즐겨찾기 규칙(최대 20곳, 시간표에 있는 강의실만)과 사용 등록 규칙은 저장 위치와 상관이 없습니다.

**선택 이유와 다른 방법과의 차이**. 서비스가 `setDoc`, `localStorage.setItem`을 직접 부르면 저장소를 바꿀 때 규칙 코드까지 고쳐야 하고, 테스트에 실제 Firestore가 필요합니다. Repository는 "목록 주기·추가·삭제·변경 알림"이라는 컬렉션 같은 인터페이스만 서비스에 보여 줍니다. DAO처럼 SQL·문서 단위가 아니라 도메인 객체(`Reservation`) 단위로 다룹니다.

```mermaid
classDiagram
  class ReservationService {
    -repository
    +create()
    +update()
    +cancel()
  }
  class ReservationRepository {
    <<interface>>
    +listAll() Reservation[]
    +create(r) Promise
    +update(r) Promise
    +subscribe(listener)
  }
  class FirestoreReservationRepository { Firestore reservations 컬렉션 }
  class LocalReservationRepository { localStorage }
  class 테스트용메모리저장소
  ReservationService --> ReservationRepository
  ReservationRepository <|.. FirestoreReservationRepository
  ReservationRepository <|.. LocalReservationRepository
  ReservationRepository <|.. 테스트용메모리저장소
```

사용 등록 Repository에는 **삭제 메서드가 없습니다**. 취소는 `update`로 `cancelledAt`을 기록하는 것이라, 인터페이스 수준에서 soft delete가 강제됩니다.

**적용 전후**. Firestore로 옮길 때(PR #26) `FavoriteService`, `ReservationService`와 기능 화면은 바뀌지 않았고, Firestore 구현 클래스 두 개와 공장(3.12)을 추가했습니다. 화면 변경은 "로컬 모드" 안내 문구를 숨기는 2곳(7줄)뿐입니다.

**동작 확인**. `FavoriteService.test.ts`(9개), `ReservationService.test.ts`(9개)가 메모리 저장소로 규칙을 검증합니다. 저장소가 실패하면 `save-failed`로 바꿔 화면이 실패를 성공처럼 표시하지 않는지도 시험합니다. Firestore 모드에서 새로고침·재로그인 후 데이터 유지를 브라우저에서 확인했습니다.

**장점과 한계**. 저장 기술 교체와 테스트가 쉬워졌습니다. 다만 Firestore의 강점인 쿼리(예: "이 강의실의 오늘 등록만")를 인터페이스로 노출하지 않고 전체 목록을 받아 앱에서 거르므로, 등록이 매우 많아지면 읽기 비용이 커집니다.

---

## 3.7 State — 사용 등록 상태별 허용 동작

**해결하려던 문제**. 사용 등록은 예정·진행 중·종료·취소됨 상태가 있고, 상태마다 허용되는 동작과 결과가 다릅니다.

| 상태 | 수정 | 취소 | 일찍 끝내기 |
|---|---|---|---|
| 예정 | 전체 수정 (검사 규칙 다시 적용) | 가능 → 취소됨 | 불가 |
| 진행 중 | 제목·종류, 끝 시각 앞당기기만 | 불가 (이미 사용함) | 가능 → 지금 칸 끝으로 |
| 종료 / 취소됨 | 불가 | 불가 | 불가 |

**선택 이유와 다른 방법과의 차이**. `if (status === 'active' && ...)` 같은 조건을 서비스의 `update`·`cancel`·`endEarly`와 화면의 버튼 표시에 각각 쓰면 같은 규칙이 다섯 곳 이상에 흩어지고, 한 곳만 고치면 화면은 버튼을 보여 주는데 서비스는 거절하는 불일치가 생깁니다. State는 상태마다 객체 하나가 "할 수 있는지(`canEdit`)"와 "하면 어떻게 되는지(`edit()`)"를 함께 책임집니다.

```mermaid
stateDiagram-v2
  [*] --> 예정 : 등록
  예정 --> 진행중 : 시작 시각이 됨
  진행중 --> 종료 : 끝 시각이 됨
  진행중 --> 종료 : 일찍 끝내기
  예정 --> 취소됨 : 취소 (cancelledAt 기록)
  종료 --> [*]
  취소됨 --> [*]
```

```mermaid
classDiagram
  class ReservationState {
    <<interface>>
    +canEdit; canCancel; canEndEarly
    +edit(r, draft, ctx) Reservation
    +cancel(r, now) Reservation
    +endEarly(r, now) Reservation
  }
  class UpcomingState
  class ActiveState
  class ClosedState { 종료 / 취소됨 }
  ReservationState <|.. UpcomingState
  ReservationState <|.. ActiveState
  ReservationState <|.. ClosedState
  ReservationService --> ReservationState : stateOf(r, now)
  MyReservationsPanel --> ReservationState : 버튼 표시
```

```ts
// src/reservations/states.ts — 상태는 저장하지 않고 시각으로 정함
export function stateOf(reservation: Reservation, now: Date): ReservationState {
  if (reservation.cancelledAt) return CANCELLED;
  if (now < slotToDate(reservation.date, reservation.start)) return UPCOMING;
  if (now < slotToDate(reservation.date, reservation.end)) return ACTIVE;
  return ENDED;
}

// src/reservations/ReservationService.ts — 서비스는 상태 객체에 맡김
async cancel(id: string) {
  const { reservation, now } = this.findOwn(id);
  const cancelled = stateOf(reservation, now).cancel(reservation, now);   // 진행 중이면 예외
  await this.save(() => this.repository.update(cancelled));
}
```

화면(`MyReservationsPanel`)도 같은 상태 객체의 `canEdit`/`canCancel`/`canEndEarly`로 버튼을 보여 주므로, 화면과 서비스의 판단이 어긋날 수 없습니다.

**적용 전후**. 상태 판단이 `stateOf` 한 곳, 상태별 동작이 클래스 세 개에 모였습니다. 상태 필드를 저장하지 않아 "끝났는데 진행 중으로 남은" 데이터가 생기지 않습니다.

**동작 확인**. `states.test.ts`(6개). 브라우저: 진행 중 등록의 수정 창에서 날짜·시작이 잠기고 끝은 원래 시각까지만 고를 수 있음, 예정 등록 취소 후 "취소됨"으로 지난 기록에 남음, 진행 중 등록 일찍 끝내기로 끝이 당겨짐. 저장 단계에서도 취소된 등록 수정이 Rules에 의해 거절됨(4.3).

**장점과 한계**. 상태 추가(예: "승인 대기")가 클래스 하나 추가로 끝납니다. 다만 상태가 4개뿐인 지금은 클래스 수가 if 문보다 많아 보이고, `ClosedState`처럼 모든 동작이 예외인 클래스도 필요합니다.

---

## 3.8 Chain of Responsibility — 사용 등록 검사

**해결하려던 문제**. 사용 등록 하나를 저장하기 전에 6가지를 검사해야 하고, 사용자에게는 **처음 걸린 이유 하나**를 보여 줘야 합니다. 순서도 중요합니다(제목이 비었는데 "수업과 겹칩니다"를 먼저 보여 주면 안 됨).

**선택 이유와 다른 방법과의 차이**. 한 함수에 if 문 6개를 나열하면 규칙 추가·순서 변경 때마다 그 함수를 고쳐야 하고, 규칙별 테스트가 어렵습니다. 배열을 돌며 검사하는 방법도 가능하지만, Chain은 각 규칙이 다음 규칙을 넘겨받는 구조라 "걸리면 멈춤"이 구조에 들어 있고, 수정 화면에서 일부 규칙만 따로 쓸 수도 있습니다(`checkTitleAndKind`를 진행 중 상태 수정에서 재사용).

```mermaid
flowchart LR
  in(["등록 입력"]) --> r1["1 BasicFieldsRule<br/>강의실·종류·제목"]
  r1 -- 통과 --> r2["2 TimeRangeRule<br/>30분 칸·08~24시·4시간"]
  r2 -- 통과 --> r3["3 BookingWindowRule<br/>지난 시간·14일"]
  r3 -- 통과 --> r4["4 ClassConflictRule<br/>정규 수업 겹침"]
  r4 -- 통과 --> r5["5 ReservationConflictRule<br/>다른 등록 겹침"]
  r5 -- 통과 --> r6["6 UserLimitRule<br/>1인 5건"]
  r6 -- 통과 --> ok(["저장"])
  r1 & r2 & r3 & r4 & r5 & r6 -- "걸림" --> err(["이유 하나 안내"])
```

```ts
// src/reservations/rules.ts
export abstract class ReservationRule {
  private next?: ReservationRule;
  then(next: ReservationRule): ReservationRule { this.next = next; return next; }
  check(context: RuleContext): RuleViolation | null {
    return this.inspect(context) ?? this.next?.check(context) ?? null;   // 걸리면 멈추고, 아니면 다음
  }
  protected abstract inspect(context: RuleContext): RuleViolation | null;
}

export class ClassConflictRule extends ReservationRule {
  protected inspect({ draft, room }: RuleContext) {
    const day = weekdayOf(draft.date);
    for (const c of room?.classes ?? []) {
      const hit = c.times.find(([d, s, e]) => d === day && s < draft.end && draft.start < e);
      if (hit) return { code: 'class-conflict', detail: `${c.name} ${slotLabel(hit[1])}~${slotLabel(hit[2])}` };
    }
    return null;
  }
}

export function buildReservationRules(): ReservationRule {   // 순서는 여기서만 정함
  const first = new BasicFieldsRule();
  first.then(new TimeRangeRule()).then(new BookingWindowRule()).then(new ClassConflictRule())
       .then(new ReservationConflictRule()).then(new UserLimitRule());
  return first;
}
```

**적용 전후**. 화면(`ReservationDialog`)은 검사 코드가 없고 `reservationService.create(draft)`가 던진 오류의 이유만 표시합니다. 새 규칙(예: "같은 강의실 하루 2건까지")은 클래스 하나와 `buildReservationRules`의 한 줄로 추가됩니다.

**동작 확인**. `rules.test.ts`(13개)가 규칙별 허용·거절과 "처음 걸린 규칙만 보고"를 검증합니다. 브라우저: 114호 IT융합 수업(16:00~17:00)과 겹치는 15:30~16:30 등록 → "정규 수업이 있습니다 (IT융합 16:00~17:00)"로 거절, 날짜를 바꾸면 등록됨. 계정 B가 A와 겹치는 시간 등록 → "다른 사람이 먼저 등록" 거절.

**장점과 한계**. 규칙이 독립적이라 이해·테스트·순서 변경이 쉽습니다. 다만 모든 규칙의 이유를 한꺼번에 보여 주려면 구조를 바꿔야 하고, 규칙들이 같은 `RuleContext`를 공유하므로 새 규칙이 새 정보를 필요로 하면 컨텍스트를 넓혀야 합니다.

---

## 3.9 Builder — 빈 강의실 검색 조건

**해결하려던 문제**. 검색 조건은 날짜, 시작 시각(또는 "지금"), 필요한 시간, 건물 4가지이고 모두 기본값이 있습니다. 화면은 바꾼 것만 지정하고 싶고, "지금" 모드는 날짜와 시작을 **함께** 정해야 합니다. 잘못된 조합(지난 날짜, 14일 뒤, 23:30부터 2시간 → 24:00 넘김)은 검색 함수에 들어가기 전에 막아야 합니다.

**선택 이유와 다른 방법과의 차이**. 생성자에 인수 4개를 넘기면 순서 실수가 쉽고 "지금" 같은 묶음 설정을 표현하기 어렵습니다. 객체 리터럴을 넘기면 검사가 검색 함수 안으로 들어가 섞입니다. Builder는 단계별 설정(`on`, `from`, `fromNow`, `atLeast`, `inBuilding`)과 마지막 검사·완성(`build`)을 분리하고, 완성된 `RoomQuery`는 `Object.freeze`로 바꿀 수 없게 합니다.

```mermaid
classDiagram
  class RoomQueryBuilder {
    -date; -start; -minSlots = 2; -buildingId = null
    +constructor(now) 기본값: 오늘·지금 칸
    +on(date) this
    +from(slot) this
    +fromNow() this
    +atLeast(slots) this
    +inBuilding(id) this
    +build() RoomQuery  «검사 후 freeze»
  }
  class RoomQuery {
    <<readonly>> date
    start
    minSlots
    buildingId
  }
  FinderPanel --> RoomQueryBuilder : 조건을 이어 부름
  RoomQueryBuilder ..> RoomQuery : build()
  findFreeRooms --> RoomQuery : 올바른 조건만 받음
```

```ts
// src/finder/FinderPanel.tsx — 화면은 바꾼 조건만 이어 부름 (Director 역할)
const builder = new RoomQueryBuilder(now).atLeast(c.minSlots).inBuilding(c.buildingId);
if (c.start === 'now') builder.fromNow();
else builder.on(c.date).from(c.start);
try { return { query: builder.build() }; }
catch (e) { return { error: e instanceof RoomQueryError ? e.message : '조건을 다시 골라 주세요.' }; }

// src/finder/RoomQuery.ts — build()에서 한 번에 검사
if (this.start + this.minSlots > SLOTS_PER_DAY)
  throw new RoomQueryError(`${slotLabel(this.start)}부터는 24:00까지 ${(SLOTS_PER_DAY - this.start) * 30}분밖에 남지 않습니다.`);
return Object.freeze({ date: this.date, start: this.start, minSlots: this.minSlots, buildingId: this.buildingId });
```

**적용 전후**. 검색 함수 `findFreeRooms`는 조건 검사 코드 없이 항상 올바른 `RoomQuery`만 받습니다. 조건 오류 문구도 Builder 한 곳에서 나옵니다.

**동작 확인**. `finder.test.ts`(14개) 중 검색 조건 테스트: 기본값, 지난 날짜·15일 뒤 거절, 24:00 넘김 거절, `fromNow`. 브라우저: 목 16:20 기본 조건에서 299곳, "공대 7호관 + 2시간 이상"에서 수업·등록이 있는 강의실 제외.

**장점과 한계**. 조건 추가(예: 최소 수용 인원)는 메서드 하나와 검사 한 줄입니다. 조건이 4개인 지금은 Builder 클래스가 다소 무겁게 느껴질 수 있습니다.

---

## 3.10 Strategy — 빈 강의실 정렬

**해결하려던 문제**. 검색 결과를 오래 비는 순 / 가까운 순 / 이름순으로 정렬합니다. 가까운 순은 기준 위치(내 위치)가 필요하고, 결과 옆에 거리("120m")도 보여 줘야 합니다.

**선택 이유와 다른 방법과의 차이**. 화면에서 `switch (sort)`로 비교 함수를 고르면 거리 표시 같은 정렬별 부가 기능도 화면에 흩어집니다. Strategy는 정렬 방법마다 객체 하나가 비교(`compare`)와 설명(`describe`)을 함께 가집니다. 가까운 순은 위치를 받아 전략을 **만드는** 함수(`nearestFirst(origin)`)라 상태를 가진 전략도 같은 인터페이스로 다룹니다.

```mermaid
classDiagram
  class SortStrategy {
    <<interface>>
    +key; label
    +compare(a, b) number
    +describe?(room) string
  }
  class longestFreeFirst
  class byRoomName
  class nearestFirst["nearestFirst(origin)"] { 거리 계산, "120m" 표시 }
  SortStrategy <|.. longestFreeFirst
  SortStrategy <|.. byRoomName
  SortStrategy <|.. nearestFirst
  FinderPanel --> SortStrategy : strategyFor(조건)
  sortRooms --> SortStrategy : compare 사용
```

```ts
// src/finder/sortStrategies.ts
export function nearestFirst(origin: readonly [number, number]): SortStrategy {
  const distance = (r: FreeRoom) => distanceMeters(origin, r.building.center as [number, number]);
  return {
    key: 'nearest', label: '가까운 순',
    compare: (a, b) => distance(a) - distance(b) || byName(a, b),
    describe: (r) => { const m = distance(r); return m < 1000 ? `${Math.round(m / 10) * 10}m` : `${(m / 1000).toFixed(1)}km`; },
  };
}

// src/finder/FinderPanel.tsx — 화면은 고르기만 함. 위치를 못 얻으면 기본 전략 유지
function strategyFor(c: FinderConditions): SortStrategy {
  if (c.sort === 'nearest' && c.origin) return nearestFirst(c.origin);
  return c.sort === 'name' ? byRoomName : longestFreeFirst;
}
```

**적용 전후**. 화면의 정렬 관련 코드는 `strategyFor` 3줄과 `strategy.describe` 표시 한 줄뿐입니다. 새 정렬(예: 큰 강의실 순)은 객체 하나 추가로 끝납니다.

**동작 확인**. `finder.test.ts`의 정렬 테스트. 브라우저: 위치를 공대3호관 근처로 바꿔 가까운 순 → 공대3호관 강의실이 "10m"와 함께 맨 위. 위치 권한을 거부하면 "위치를 확인하지 못해…" 안내 후 오래 비는 순 유지(배포 주소는 http라 이 경로로 동작).

**장점과 한계**. 정렬 추가·테스트가 쉽습니다. 전략이 3개뿐이라 함수 3개로도 충분해 보이지만, `describe`처럼 정렬별 부가 동작이 생기면서 객체로 묶은 효과가 생겼습니다.

---

## 3.11 Composite — 건물 → 층 → 강의실 묶음

**해결하려던 문제**. 건물 상세에서 강의실을 층별로 묶어 "2층 · 5개 중 3개 비어 있음"을 보여 줘야 합니다. 그런데 지도 건물 하나에 시간표 건물이 여러 개인 경우(자연과학대학 = 1·2·4호관·본관)는 건물 → 층 → 강의실로 단계가 하나 더 생깁니다.

**선택 이유와 다른 방법과의 차이**. 단계가 2개인 경우와 3개인 경우를 따로 그리면 화면 코드가 두 벌이 되고, 개수를 단계마다 다시 세야 합니다. Composite는 강의실(잎)과 묶음(가지)이 같은 인터페이스(`summary()`)를 가져, 몇 단계든 같은 방법으로 개수를 구하고 재귀로 그립니다.

```mermaid
classDiagram
  class RoomNode {
    <<interface>>
    +key; label
    +summary() total, empty
  }
  class RoomLeaf~T~ {
    item: T
    summary() = 1 또는 0
  }
  class RoomGroup~T~ {
    children: RoomNode[]
    +add(child) this
    +summary() 자식 합
    +leaves() RoomLeaf[]
  }
  RoomNode <|.. RoomLeaf
  RoomNode <|.. RoomGroup
  RoomGroup o-- RoomNode : children
```

```ts
// src/timetable/roomTree.ts — 자식이 강의실이든 묶음이든 같은 방법으로 더함
summary(): StatusSummary {
  return this.children.reduce((sum, child) => {
    const s = child.summary();
    return { total: sum.total + s.total, empty: sum.empty + s.empty };
  }, { total: 0, empty: 0 });
}

// src/RoomPanel.tsx — 화면은 깊이를 모르고 재귀로 그림
const renderGroup = (group: RoomGroup<Row>) => {
  const { total: count, empty } = group.summary();
  ... group.children.filter(isVisible).map((child) => (child instanceof RoomGroup ? renderGroup(child) : renderRoom(child)))
};
```

"빈 강의실만" 필터도 `node.summary().empty > 0`으로 층·건물 단위에 똑같이 적용됩니다.

**적용 전후**. 적용 전에는 강의실이 층 구분 없는 한 줄 목록이었습니다. 적용 후 어느 단계의 개수든 `summary()` 하나로 구하고, 그리기는 `renderGroup` 하나가 깊이와 상관없이 처리합니다.

**동작 확인**. `roomTree.test.ts`(6개): 층 판정(`204`→2층, `B11`→지하, `1020`→1층), 단계별 합계 일치. 브라우저: 자연과학대학 상세가 건물 → 층 → 강의실 3단계로 나오고 합계 36개 중 15개 = 단계별 합과 같음.

**장점과 한계**. 단계가 늘어도 화면·집계 코드가 바뀌지 않습니다. 다만 `instanceof`로 잎과 가지를 구분해 그리는 부분은 남아 있습니다.

---

## 3.12 Abstract Factory — 로그인·저장소 계열 선택

**해결하려던 문제**. 앱에는 Firebase 계열(Firebase 로그인 + Firestore 저장소 2개)과 로컬 계열(로컬 로그인 + localStorage 저장소 2개)이 있습니다. `.env`가 없는 GitHub Actions와 개발 초기에는 로컬 계열을 써야 합니다. 그런데 **섞이면 안 됩니다**. Firebase로 로그인했는데 즐겨찾기만 localStorage에 있으면 다른 PC에서 사라지고, Security Rules의 보호도 받지 못합니다.

**선택 이유와 다른 방법과의 차이**. Firebase 로그인을 붙인 직후(PR #25)에는 `auth/index.ts`만 `.env`를 보고 로그인 구현을 골랐고, 즐겨찾기·사용 등록은 여전히 localStorage였습니다. 바로 위에서 말한 "섞인" 상태입니다. 각 `index.ts`가 따로 고르게 고치면 조건이 세 곳에 생겨 같은 일이 다시 일어날 수 있습니다. Abstract Factory는 "서로 맞는 객체 묶음"을 만드는 공장 하나를 앱 시작 시 한 번 고르게 해, 섞임을 구조적으로 막습니다.

```mermaid
classDiagram
  class Backend {
    <<interface>>
    +kind
    +createAuthService() AuthService
    +createFavoriteRepository(auth) FavoriteRepository
    +createReservationRepository(auth) ReservationRepository
  }
  class FirebaseBackend
  class LocalBackend
  Backend <|.. FirebaseBackend
  Backend <|.. LocalBackend
  FirebaseBackend ..> FirebaseAuthService
  FirebaseBackend ..> FirestoreFavoriteRepository
  FirebaseBackend ..> FirestoreReservationRepository
  LocalBackend ..> LocalAuthService
  LocalBackend ..> LocalFavoriteRepository
  LocalBackend ..> LocalReservationRepository
  appBackend --> Backend : chooseBackend(app, storage)
```

```ts
// src/backend.ts
export function chooseBackend(app: FirebaseApp | null, storage: KeyValueStorage): Backend {
  return app ? new FirebaseBackend(app) : new LocalBackend(storage);
}

// src/appBackend.ts — 앱 전체에서 한 번만 고름
export const backend: Backend = chooseBackend(getFirebaseApp(), window.localStorage);

// src/favorites/index.ts — 각 기능은 공장에 요청만 함
export const favoriteService = new FavoriteService(backend.createFavoriteRepository(authService), authService, ...);
```

**적용 전후**. 구현을 고르는 곳이 `chooseBackend` 하나라, 로그인과 저장소가 다른 계열이 되는 경우가 없습니다. 화면의 "로컬 모드: 이 브라우저에만 저장" 안내도 `backend.kind`로 판단해, Firebase 모드에서 이 문구가 잘못 보이던 문제를 함께 고쳤습니다.

**동작 확인**. `backend.test.ts`(2개): Firebase 앱이 있으면 세 객체가 모두 Firebase 계열, 없으면 모두 로컬 계열. GitHub Actions(`.env` 없음)에서 로컬 계열로 테스트·빌드 통과, 배포 빌드(`.env` 있음)는 Firebase 계열로 동작.

**장점과 한계**. 계열 추가(예: 테스트용 메모리 계열)는 클래스 하나입니다. 반대로 계열에 새 종류의 객체(예: 알림 저장소)를 더하면 인터페이스와 모든 공장을 함께 고쳐야 합니다.
