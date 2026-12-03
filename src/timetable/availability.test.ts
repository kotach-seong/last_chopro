import { describe, expect, it } from 'vitest';
import { busyRanges, freeWindowFrom } from './availability';
import type { TimetableRoom } from './types';

// 목요일(3) 10:00~12:00, 15:00~16:00 수업 / 월요일(0) 09:00~10:00 수업
const room: TimetableRoom = {
  id: '테스트관 101',
  campus: '전주',
  building: '테스트관',
  room: '101',
  classes: [
    { name: '자료구조', professor: '', section: '', group: '', times: [[3, 4, 8]] },
    { name: '운영체제', professor: '', section: '', group: '', times: [[3, 14, 16], [0, 2, 4]] },
  ],
};

describe('빈 시간 계산', () => {
  it('그 요일 수업과 사용 등록을 시작 순으로 모은다', () => {
    expect(busyRanges(room, 3, [{ start: 20, end: 22 }])).toEqual([
      { start: 4, end: 8 },
      { start: 14, end: 16 },
      { start: 20, end: 22 },
    ]);
    expect(busyRanges(room, 0)).toEqual([{ start: 2, end: 4 }]);
  });

  it('비어 있으면 다음 사용 전까지, 사용 중이면 null', () => {
    const busy = busyRanges(room, 3);
    expect(freeWindowFrom(busy, 8)).toEqual({ start: 8, end: 14 }); // 12:00~15:00
    expect(freeWindowFrom(busy, 5)).toBeNull(); // 10:30 수업 중
    expect(freeWindowFrom(busy, 16)).toEqual({ start: 16, end: 32 }); // 16:00~24:00
    expect(freeWindowFrom(busy, 0)).toEqual({ start: 0, end: 4 });
  });
});
