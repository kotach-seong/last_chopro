import { describe, expect, it } from 'vitest';
import { formatRange, parsePeriod, parseSchedule, slotStartMinutes, formatMinutes, toRanges } from './slots';

describe('parsePeriod', () => {
  it('1A는 09:00, 1B는 09:30에 시작한다', () => {
    expect(formatMinutes(slotStartMinutes(parsePeriod('월1-A')!.slot))).toBe('09:00');
    expect(formatMinutes(slotStartMinutes(parsePeriod('월1-B')!.slot))).toBe('09:30');
  });

  it('0교시는 08:00, 15B는 23:30에 시작한다', () => {
    expect(formatMinutes(slotStartMinutes(parsePeriod('화0-A')!.slot))).toBe('08:00');
    expect(formatMinutes(slotStartMinutes(parsePeriod('화15-B')!.slot))).toBe('23:30');
  });

  it('요일을 0(월)~6(일)로 바꾼다', () => {
    expect(parsePeriod('월3-A')!.day).toBe(0);
    expect(parsePeriod('금3-A')!.day).toBe(4);
    expect(parsePeriod('일3-A')!.day).toBe(6);
  });

  it('형식이 다르면 null', () => {
    expect(parsePeriod('월1')).toBeNull();
    expect(parsePeriod('월16-A')).toBeNull();
    expect(parsePeriod('x1-A')).toBeNull();
  });
});

describe('parseSchedule / toRanges', () => {
  it('이어진 칸을 하나의 구간으로 묶는다', () => {
    const { slots, unknown } = parseSchedule('수4-A,수4-B,금3-A,금3-B,금4-A,금4-B');
    expect(unknown).toEqual([]);
    expect(toRanges(slots).map(formatRange)).toEqual(['수 12:00~13:00', '금 11:00~13:00']);
  });

  it('떨어진 칸은 따로 둔다', () => {
    const { slots } = parseSchedule('월1-A,월1-B,월3-A');
    expect(toRanges(slots).map(formatRange)).toEqual(['월 09:00~10:00', '월 11:00~11:30']);
  });

  it('해석하지 못한 조각을 따로 알려 준다', () => {
    expect(parseSchedule('월1-A, 미정').unknown).toEqual(['미정']);
  });

  it('중복 칸은 한 번만 센다', () => {
    const { slots } = parseSchedule('월1-A,월1-A,월1-B');
    expect(toRanges(slots)).toEqual([{ day: 0, start: 2, end: 4 }]);
  });
});
