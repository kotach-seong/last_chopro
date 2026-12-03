import { describe, expect, it } from 'vitest';
import { parseRooms } from './parseRoom.ts';

describe('parseRooms', () => {
  it('캠퍼스·건물·호실로 나눈다 (건물 이름의 띄어쓰기는 뺀다)', () => {
    expect(parseRooms('전주:공과대학 5호관 507')).toEqual([{ campus: '전주', building: '공과대학5호관', room: '507' }]);
  });

  it('지하·가지 번호 호실도 읽는다', () => {
    expect(parseRooms('전주:중앙도서관 B111')[0].room).toBe('B111');
    expect(parseRooms('전주:공과대학 5호관 509-1')[0].room).toBe('509-1');
  });

  it('강의실이 여러 개면 모두 돌려준다', () => {
    expect(parseRooms('전주:공과대학 9호관 301 전주:공과대학 8호관 302')).toEqual([
      { campus: '전주', building: '공과대학9호관', room: '301' },
      { campus: '전주', building: '공과대학8호관', room: '302' },
    ]);
  });

  it('줄바꿈으로 떨어진 캠퍼스 이름("전 주:")도 읽는다', () => {
    expect(parseRooms('전주:농업생명과학대학3호관 408 전 주:농업생명과학대학3호관 415').map((r) => r.room)).toEqual(['408', '415']);
  });

  it('호실이 없으면 room은 null', () => {
    expect(parseRooms('전주:체육관')).toEqual([{ campus: '전주', building: '체육관', room: null }]);
  });

  it('칸 끝에 남은 ":"는 무시한다', () => {
    expect(parseRooms('전주:공과대학 6호관 516 :')).toEqual([{ campus: '전주', building: '공과대학6호관', room: '516' }]);
  });

  it('빈 칸이나 ":"만 있으면 강의실 없음', () => {
    expect(parseRooms('')).toEqual([]);
    expect(parseRooms(':')).toEqual([]);
  });
});
