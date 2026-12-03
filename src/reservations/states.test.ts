import { describe, expect, it, vi } from 'vitest';
import { stateOf } from './states';
import { ReservationError, type Reservation } from './types';

// 2026-12-03 16:00~18:00 등록
const base: Reservation = {
  id: 'r1',
  roomId: '테스트관 101',
  kind: 'club',
  title: '동아리 모임',
  date: '2026-12-03',
  start: 16,
  end: 20,
  ownerId: 'me',
  ownerNickname: '나',
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
};
const at = (h: number, m = 0) => new Date(2026, 11, 3, h, m);

function codeOf(action: () => unknown): string {
  try {
    action();
    return 'no error';
  } catch (error) {
    return error instanceof ReservationError ? error.code : 'other error';
  }
}

describe('사용 등록 상태 (State)', () => {
  it('시각과 취소 여부로 상태가 정해진다 (끝 시각이 지나면 자동 종료)', () => {
    expect(stateOf(base, at(15, 59)).status).toBe('upcoming');
    expect(stateOf(base, at(16)).status).toBe('active');
    expect(stateOf(base, at(17, 59)).status).toBe('active');
    expect(stateOf(base, at(18)).status).toBe('ended');
    expect(stateOf({ ...base, cancelledAt: 'x' }, at(15)).status).toBe('cancelled');
  });

  it('예정: 전체 검사를 거쳐 고칠 수 있고, 취소하면 지우지 않고 취소 시각만 남긴다', () => {
    const state = stateOf(base, at(15));
    const validate = vi.fn();
    const edited = state.edit(base, { ...base, title: '  새 제목 ', start: 18 }, { now: at(15), validate });
    expect(validate).toHaveBeenCalledOnce();
    expect(edited).toMatchObject({ id: 'r1', title: '새 제목', start: 18 });

    const cancelled = state.cancel(base, at(15));
    expect(cancelled).toMatchObject({ id: 'r1', title: '동아리 모임', cancelledAt: at(15).toISOString() });
    expect(codeOf(() => state.endEarly(base, at(15)))).toBe('not-active');
  });

  it('예정: 검사 규칙에 걸리면 고치지 않는다', () => {
    const validate = () => {
      throw new ReservationError('class-conflict');
    };
    expect(codeOf(() => stateOf(base, at(15)).edit(base, base, { now: at(15), validate }))).toBe('class-conflict');
  });

  it('진행 중: 취소는 안 되고, 제목과 끝 시각 앞당기기만 된다', () => {
    const state = stateOf(base, at(16, 40));
    const ctx = { now: at(16, 40), validate: vi.fn() };
    expect(codeOf(() => state.cancel(base, at(16, 40)))).toBe('already-started');
    expect(state.edit(base, { ...base, title: '바뀐 제목', end: 18 }, ctx)).toMatchObject({ title: '바뀐 제목', end: 18 });
    expect(codeOf(() => state.edit(base, { ...base, end: 22 }, ctx))).toBe('active-limited'); // 늘리기
    expect(codeOf(() => state.edit(base, { ...base, start: 15 }, ctx))).toBe('active-limited'); // 시작 옮기기
    expect(codeOf(() => state.edit(base, { ...base, roomId: '다른관 1' }, ctx))).toBe('active-limited');
    expect(codeOf(() => state.edit(base, { ...base, end: 17 }, ctx))).toBe('active-limited'); // 이미 지난 16:30
    expect(codeOf(() => state.edit(base, { ...base, title: '' }, ctx))).toBe('invalid-title');
    expect(ctx.validate).not.toHaveBeenCalled();
  });

  it('진행 중: 일찍 끝내면 지금 30분 칸이 끝나는 시각으로 끝이 당겨진다', () => {
    const ended = stateOf(base, at(16, 40)).endEarly(base, at(16, 40));
    expect(ended.end).toBe(18); // 17:00
    expect(stateOf(ended, at(17)).status).toBe('ended');
  });

  it('종료·취소됨: 아무것도 바꿀 수 없다', () => {
    const cases: [Reservation, Date][] = [
      [base, at(19)],
      [{ ...base, cancelledAt: 'x' }, at(15)],
    ];
    for (const [reservation, now] of cases) {
      const state = stateOf(reservation, now);
      expect(state.canEdit || state.canCancel || state.canEndEarly).toBe(false);
      expect(codeOf(() => state.edit(reservation, reservation, { now, validate: vi.fn() }))).toBe('not-editable');
      expect(codeOf(() => state.cancel(reservation, now))).toBe('not-editable');
      expect(codeOf(() => state.endEarly(reservation, now))).toBe('not-editable');
    }
  });
});
