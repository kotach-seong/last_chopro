import { describe, expect, it } from 'vitest';
import type { TimetableRoom } from '../timetable/types';
import { buildReservationRules, MAX_UPCOMING_PER_USER, type RuleContext } from './rules';
import type { Reservation, ReservationDraft } from './types';

// 2026-12-03(목) 15:12
const NOW = new Date(2026, 11, 3, 15, 12);

// 목요일(3) 10:00~12:00 자료구조 수업이 있는 강의실
const ROOM: TimetableRoom = {
  id: '테스트관 101',
  campus: '전주',
  building: '테스트관',
  room: '101',
  classes: [{ name: '자료구조', professor: '김교수', section: '01', group: '', times: [[3, 4, 8]] }],
};

const draft = (over: Partial<ReservationDraft> = {}): ReservationDraft => ({
  roomId: ROOM.id,
  kind: 'club',
  title: '동아리 정기 모임',
  date: '2026-12-03',
  start: 16, // 16:00
  end: 20, // 18:00
  ...over,
});

let seq = 0;
const saved = (over: Partial<Reservation> = {}): Reservation => ({
  ...draft(),
  id: `r${++seq}`,
  ownerId: 'other',
  ownerNickname: '다른학생',
  createdAt: NOW.toISOString(),
  updatedAt: NOW.toISOString(),
  ...over,
});

function check(over: Partial<ReservationDraft> = {}, context: Partial<RuleContext> = {}) {
  return buildReservationRules().check({ draft: draft(over), ownerId: 'me', now: NOW, room: ROOM, existing: [], ...context });
}

describe('사용 등록 검사 규칙 (Chain of Responsibility)', () => {
  it('올바른 등록은 모든 규칙을 통과한다', () => {
    expect(check()).toBeNull();
  });

  it('시간표에 없는 강의실은 거절한다', () => {
    expect(check({}, { room: undefined })?.code).toBe('not-found');
  });

  it('제목은 공백을 빼고 2~30자여야 한다', () => {
    expect(check({ title: ' 가 ' })?.code).toBe('invalid-title');
    expect(check({ title: '가'.repeat(31) })?.code).toBe('invalid-title');
    expect(check({ title: '가나' })).toBeNull();
  });

  it('정해진 종류만 받는다', () => {
    expect(check({ kind: 'party' as never })?.code).toBe('invalid-kind');
  });

  it('시작이 끝보다 늦거나, 08:00~24:00 밖이거나, 날짜가 이상하면 거절한다', () => {
    expect(check({ start: 20, end: 20 })?.code).toBe('invalid-time');
    expect(check({ start: 30, end: 33 })?.code).toBe('invalid-time');
    expect(check({ date: '2026-02-30' })?.code).toBe('invalid-time');
    expect(check({ start: 16.5 })?.code).toBe('invalid-time');
  });

  it('최대 4시간(8칸)까지만 등록할 수 있다', () => {
    expect(check({ start: 16, end: 24 })).toBeNull();
    expect(check({ start: 16, end: 25 })?.code).toBe('too-long');
  });

  it('이미 지난 시간은 안 되지만, 지금 진행 중인 30분 칸부터는 된다', () => {
    expect(check({ start: 12, end: 14 })?.code).toBe('past'); // 14:00~15:00
    expect(check({ start: 14, end: 16 })).toBeNull(); // 15:00~ (지금 15:12)
    expect(check({ date: '2026-12-02' })?.code).toBe('past');
  });

  it('오늘부터 14일 뒤까지만 등록할 수 있다', () => {
    expect(check({ date: '2026-12-17' })).toBeNull();
    expect(check({ date: '2026-12-18' })?.code).toBe('too-far');
  });

  it('정규 수업과 겹치면 수업 이름과 함께 거절한다', () => {
    // 다음 주 목요일 11:00~13:00 → 자료구조(10:00~12:00)와 겹침
    const result = check({ date: '2026-12-10', start: 6, end: 10 });
    expect(result).toEqual({ code: 'class-conflict', detail: '자료구조 10:00~12:00' });
    // 같은 시간이라도 금요일은 수업이 없음
    expect(check({ date: '2026-12-11', start: 6, end: 10 })).toBeNull();
    // 수업이 끝나는 12:00부터는 됨
    expect(check({ date: '2026-12-10', start: 8, end: 10 })).toBeNull();
  });

  it('다른 사람이 먼저 등록한 시간과 겹치면 거절하고, 취소된 등록은 무시한다', () => {
    const other = saved({ start: 18, end: 22 }); // 17:00~19:00
    expect(check({}, { existing: [other] })?.code).toBe('reservation-conflict');
    expect(check({}, { existing: [{ ...other, cancelledAt: NOW.toISOString() }] })).toBeNull();
    // 바로 이어지는 시간은 겹치지 않음
    expect(check({ start: 14, end: 18 }, { existing: [other] })).toBeNull();
    // 다른 강의실이면 상관없음
    expect(check({}, { existing: [{ ...other, roomId: '테스트관 102' }] })).toBeNull();
  });

  it('수정할 때는 자기 자신과 겹친다고 하지 않는다', () => {
    const mine = saved({ ownerId: 'me' });
    expect(check({ end: 21 }, { existing: [mine], editingId: mine.id })).toBeNull();
  });

  it(`한 사람이 가진 예정 등록은 ${MAX_UPCOMING_PER_USER}건까지다 (취소·종료된 것은 세지 않음)`, () => {
    const mine = Array.from({ length: MAX_UPCOMING_PER_USER }, (_, i) =>
      saved({ ownerId: 'me', roomId: `다른관 ${i}`, date: '2026-12-05' }),
    );
    expect(check({}, { existing: mine })?.code).toBe('limit-exceeded');
    const oneCancelled = mine.map((r, i) => (i === 0 ? { ...r, cancelledAt: NOW.toISOString() } : r));
    expect(check({}, { existing: oneCancelled })).toBeNull();
    const oneEnded = mine.map((r, i) => (i === 0 ? { ...r, date: '2026-12-01' } : r));
    expect(check({}, { existing: oneEnded })).toBeNull();
  });

  it('여러 규칙에 걸리면 앞쪽 규칙의 이유 하나만 알려 준다', () => {
    expect(check({ title: '', start: 20, end: 20 })?.code).toBe('invalid-title');
  });
});
