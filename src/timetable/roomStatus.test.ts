import { describe, expect, it } from 'vitest';
import { countEmptyRooms, describeStatus, getRoomStatus, toDaySlot, type ClassBlock } from './roomStatus';
import type { TimetableRoom } from './types';

// 2026-12-03은 목요일(요일 3)
const at = (time: string) => new Date(`2026-12-03T${time}:00`);

const room: TimetableRoom = {
  id: '진수당 362',
  campus: '전주',
  building: '진수당',
  room: '362',
  classes: [
    { name: '자료구조', professor: '김교수', section: '1', group: '', times: [[3, 2, 6]] }, // 목 09:00~11:00
    { name: '운영체제', professor: '이교수', section: '1', group: '', times: [[3, 12, 14], [0, 2, 4]] }, // 목 14:00~15:00, 월 09:00~10:00
  ],
};

describe('toDaySlot', () => {
  it('목요일 09:00은 요일 3, 칸 2', () => {
    expect(toDaySlot(at('09:00'))).toEqual({ day: 3, slot: 2 });
    expect(toDaySlot(at('09:29'))).toEqual({ day: 3, slot: 2 });
    expect(toDaySlot(at('09:30'))).toEqual({ day: 3, slot: 3 });
  });

  it('일요일은 6, 08:00 이전은 음수 칸', () => {
    expect(toDaySlot(new Date('2026-12-06T10:00:00')).day).toBe(6);
    expect(toDaySlot(at('07:00')).slot).toBeLessThan(0);
  });
});

describe('getRoomStatus', () => {
  it('수업 중이면 비어 있지 않고 끝나는 시각을 알려 준다', () => {
    const status = getRoomStatus(room, at('10:15'));
    expect(status.empty).toBe(false);
    expect(describeStatus(status)).toBe('수업 중 · 자료구조 ~11:00');
  });

  it('수업이 끝나는 시각 정각에는 비어 있다', () => {
    expect(getRoomStatus(room, at('11:00')).empty).toBe(true);
  });

  it('수업 사이에는 다음 수업 시작 시각까지 비어 있다', () => {
    expect(describeStatus(getRoomStatus(room, at('12:30')))).toBe('비어 있음 · 14:00까지');
  });

  it('08:00 이전에는 첫 수업까지 비어 있다', () => {
    expect(describeStatus(getRoomStatus(room, at('07:00')))).toBe('비어 있음 · 09:00까지');
  });

  it('마지막 수업 뒤에는 오늘 남은 수업 없음', () => {
    expect(describeStatus(getRoomStatus(room, at('18:00')))).toBe('비어 있음 · 오늘 남은 수업 없음');
  });

  it('오늘 수업만 시작 순으로 모은다 (다른 요일 수업 제외)', () => {
    expect(getRoomStatus(room, at('08:00')).today.map((c) => c.name)).toEqual(['자료구조', '운영체제']);
  });

  it('비정기 사용 등록도 사용 중으로 계산하고 수업과 구분해서 안내한다', () => {
    const extra = [{ name: '취업 특강', professor: '', start: 22, end: 24, source: 'reservation' as const, tag: '특강·세미나' }]; // 19:00~20:00
    expect(describeStatus(getRoomStatus(room, at('18:00'), extra))).toBe('비어 있음 · 19:00까지');
    const status = getRoomStatus(room, at('19:30'), extra);
    expect(status.empty).toBe(false);
    expect(describeStatus(status)).toBe("사용 중 · 특강·세미나 '취업 특강' ~20:00");
    expect(getRoomStatus(room, at('08:00'), extra).today.map((c) => c.name)).toEqual(['자료구조', '운영체제', '취업 특강']);
  });
});

describe('countEmptyRooms', () => {
  it('지금 수업이 없는 강의실 수와 전체 수를 센다', () => {
    const free: TimetableRoom = { ...room, id: '빈방', classes: [] };
    expect(countEmptyRooms([room, free], at('10:15'))).toEqual({ empty: 1, total: 2 });
    expect(countEmptyRooms([room, free], at('11:00'))).toEqual({ empty: 2, total: 2 });
    expect(countEmptyRooms([], at('11:00'))).toEqual({ empty: 0, total: 0 });
  });

  it('한 강의실의 학생 사용 등록을 시작부터 종료 직전까지만 건물 집계에 반영한다', () => {
    const free: TimetableRoom = { ...room, id: '빈방', classes: [] };
    const extra: ClassBlock = { name: '동아리 모임', professor: '', start: 6, end: 8, source: 'reservation' };
    const byRoom = new Map([[free.id, [extra]]]);
    expect(countEmptyRooms([room, free], at('10:59'), byRoom)).toEqual({ empty: 1, total: 2 });
    expect(countEmptyRooms([room, free], at('11:00'), byRoom)).toEqual({ empty: 1, total: 2 });
    expect(countEmptyRooms([room, free], at('12:00'), byRoom)).toEqual({ empty: 2, total: 2 });
  });
});
