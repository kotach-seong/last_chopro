/**
 * 강의실이 지금 비었는지 계산하는 규칙
 * (처음에는 RoomPanel 안에 있던 계산을, 즐겨찾기 화면에서도 쓰게 되어 따로 뺌)
 */
import { formatMinutes, slotStartMinutes } from './slots';
import type { TimetableRoom } from './types';

export interface ClassBlock {
  name: string;
  professor: string;
  start: number;
  end: number;
}

export interface RoomStatus {
  /** 지금 수업이 없으면 true */
  empty: boolean;
  /** 지금 진행 중인 수업 */
  current?: ClassBlock;
  /** 오늘 지금 이후에 시작하는 첫 수업 */
  next?: ClassBlock;
  /** 오늘 수업 전체 (시작 순) */
  today: ClassBlock[];
}

/** 날짜 → 요일(0=월)과 30분 칸 번호. 08:00 이전이면 칸 번호가 음수 */
export function toDaySlot(date: Date): { day: number; slot: number } {
  const minutes = date.getHours() * 60 + date.getMinutes();
  return { day: (date.getDay() + 6) % 7, slot: Math.floor((minutes - 8 * 60) / 30) };
}

export function getRoomStatus(room: TimetableRoom, date: Date): RoomStatus {
  const { day, slot } = toDaySlot(date);
  const today = room.classes
    .flatMap((c) => c.times.filter(([d]) => d === day).map(([, start, end]) => ({ name: c.name, professor: c.professor, start, end })))
    .sort((a, b) => a.start - b.start);
  const current = today.find((c) => c.start <= slot && slot < c.end);
  const next = today.find((c) => c.start > slot);
  return { empty: !current, current, next, today };
}

/** 칸 번호 → "09:00" */
export const slotTime = (slot: number) => formatMinutes(slotStartMinutes(slot));

/** 상태를 한 줄 문구로: "수업 중 · 자료구조 ~16:00" / "비어 있음 · 16:00까지" */
export function describeStatus(status: RoomStatus): string {
  if (status.current) return `수업 중 · ${status.current.name} ~${slotTime(status.current.end)}`;
  if (status.next) return `비어 있음 · ${slotTime(status.next.start)}까지`;
  return '비어 있음 · 오늘 남은 수업 없음';
}
