import { useSyncExternalStore } from 'react';
import { authService } from '../auth';
import { backend } from '../appBackend';
import { ROOM_BY_ID } from '../data/rooms';
import type { ClassBlock } from '../timetable/roomStatus';
import { ReservationService } from './ReservationService';
import { toDateKey } from './time';
import { RESERVATION_KINDS, type Reservation } from './types';

/** 저장 위치(Firestore / 로컬)는 `src/backend.ts`가 정함 */
export const reservationService = new ReservationService({
  repository: backend.createReservationRepository(authService),
  auth: authService,
  findRoom: (roomId) => ROOM_BY_ID.get(roomId)?.room,
});

/** 모든 사용 등록. 등록·수정·취소가 일어나면 다시 그려짐 (Observer) */
export function useReservations(): readonly Reservation[] {
  return useSyncExternalStore(reservationService.subscribe, reservationService.all);
}

/** 그날 강의실별 사용 등록을 시간표 칸 모양으로 (취소된 것 제외) */
export function reservationBlocksByRoom(reservations: readonly Reservation[], date: Date): Map<string, ClassBlock[]> {
  const dateKey = toDateKey(date);
  const map = new Map<string, ClassBlock[]>();
  for (const r of reservations) {
    if (r.cancelledAt || r.date !== dateKey) continue;
    const block: ClassBlock = { name: r.title, professor: r.ownerNickname, start: r.start, end: r.end, source: 'reservation', tag: RESERVATION_KINDS[r.kind] };
    map.set(r.roomId, [...(map.get(r.roomId) ?? []), block]);
  }
  return map;
}

export { reservationErrorMessage } from './ReservationService';
