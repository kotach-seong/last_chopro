/** 조건에 맞는 빈 강의실 찾기 (수업 + 학생 사용 등록 반영) */
import type { Reservation } from '../reservations/types';
import { weekdayOf } from '../reservations/time';
import type { Building } from '../search/searchBuildings';
import { busyRanges, freeWindowFrom, type BusyRange } from '../timetable/availability';
import type { TimetableRoom } from '../timetable/types';
import type { RoomQuery } from './RoomQuery';

export interface RoomEntry {
  room: TimetableRoom;
  building: Building;
}

export interface FreeRoom extends RoomEntry {
  /** 비어 있는 구간 [start, end) — start는 검색 시작 칸 */
  free: BusyRange;
}

export function findFreeRooms(query: RoomQuery, entries: Iterable<RoomEntry>, reservations: readonly Reservation[]): FreeRoom[] {
  const weekday = weekdayOf(query.date);
  // 그날 강의실별 사용 등록 (취소된 것 제외)
  const booked = new Map<string, BusyRange[]>();
  for (const r of reservations) {
    if (r.cancelledAt || r.date !== query.date) continue;
    booked.set(r.roomId, [...(booked.get(r.roomId) ?? []), { start: r.start, end: r.end }]);
  }

  const result: FreeRoom[] = [];
  for (const entry of entries) {
    if (query.buildingId && entry.building.id !== query.buildingId) continue;
    const free = freeWindowFrom(busyRanges(entry.room, weekday, booked.get(entry.room.id)), query.start);
    if (free && free.end - free.start >= query.minSlots) result.push({ ...entry, free });
  }
  return result;
}
