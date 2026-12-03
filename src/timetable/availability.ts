/**
 * 강의실이 언제 비어 있는지: 정규 수업 + 학생 사용 등록을 합쳐서 계산
 * (빈 강의실 찾기에서 씀. 시간은 30분 칸, 0 = 08:00, 32 = 24:00)
 */
import { SLOTS_PER_DAY } from './slots';
import type { TimetableRoom } from './types';

/** 사용 중인 구간 하나 [start, end) */
export interface BusyRange {
  start: number;
  end: number;
}

/** 그날 이 강의실의 사용 중 구간 (수업은 요일로, 사용 등록은 날짜로 이미 걸러서 넘김) */
export function busyRanges(room: TimetableRoom, weekday: number, extra: readonly BusyRange[] = []): BusyRange[] {
  const classes = room.classes.flatMap((c) => c.times.filter(([d]) => d === weekday).map(([, start, end]) => ({ start, end })));
  return [...classes, ...extra].sort((a, b) => a.start - b.start);
}

/**
 * start 칸부터 이어서 비어 있는 구간. start 칸이 사용 중이면 null
 * 예) 수업이 10:00~12:00, 15:00~16:00 이면 12:00부터는 [12:00, 15:00)
 */
export function freeWindowFrom(busy: readonly BusyRange[], start: number): BusyRange | null {
  if (busy.some((b) => b.start <= start && start < b.end)) return null;
  const nextStart = busy.filter((b) => b.start > start).reduce((min, b) => Math.min(min, b.start), SLOTS_PER_DAY);
  return { start, end: nextStart };
}
