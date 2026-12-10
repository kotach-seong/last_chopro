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
  /** 정규 수업(기본)인지, 학생이 등록한 비정기 사용인지 */
  source?: 'class' | 'reservation';
  /** 비정기 사용의 종류 (예: '특강·세미나') */
  tag?: string;
}

export interface RoomStatus {
  /** 지금 수업도 사용 등록도 없으면 true */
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

/**
 * @param extra 오늘 이 강의실의 비정기 사용 등록 (정규 수업과 같은 방식으로 '사용 중'이 됨)
 */
export function getRoomStatus(room: TimetableRoom, date: Date, extra: readonly ClassBlock[] = []): RoomStatus {
  const { day, slot } = toDaySlot(date);
  const today = room.classes
    .flatMap((c) => c.times.filter(([d]) => d === day).map(([, start, end]) => ({ name: c.name, professor: c.professor, start, end })))
    .concat(extra)
    .sort((a, b) => a.start - b.start);
  const current = today.find((c) => c.start <= slot && slot < c.end);
  const next = today.find((c) => c.start > slot);
  return { empty: !current, current, next, today };
}

/** 칸 번호 → "09:00" */
export const slotTime = (slot: number) => formatMinutes(slotStartMinutes(slot));

/** 상태를 한 줄 문구로: "수업 중 · 자료구조 ~16:00" / "사용 중 · 특강·세미나 '취업 특강' ~18:00" / "비어 있음 · 16:00까지" */
export function describeStatus(status: RoomStatus): string {
  if (status.current?.source === 'reservation') return `사용 중 · ${status.current.tag} '${status.current.name}' ~${slotTime(status.current.end)}`;
  if (status.current) return `수업 중 · ${status.current.name} ~${slotTime(status.current.end)}`;
  if (status.next) return `비어 있음 · ${slotTime(status.next.start)}까지`;
  return '비어 있음 · 오늘 남은 수업 없음';
}

/** 목록 점 색: 비어 있음(초록) / 수업 중(빨강) / 학생 사용 중(주황) */
export function statusTone(status: RoomStatus): 'empty' | 'busy' | 'reserved' {
  if (!status.current) return 'empty';
  return status.current.source === 'reservation' ? 'reserved' : 'busy';
}

/** 첫 화면은 수업만, 지도는 학생 사용 등록도 반영합니다. */
export function countEmptyRooms(
  rooms: Iterable<TimetableRoom>,
  date: Date,
  extraByRoom?: ReadonlyMap<string, readonly ClassBlock[]>,
): { empty: number; total: number } {
  let empty = 0;
  let total = 0;
  for (const room of rooms) {
    total += 1;
    if (getRoomStatus(room, date, extraByRoom?.get(room.id)).empty) empty += 1;
  }
  return { empty, total };
}
