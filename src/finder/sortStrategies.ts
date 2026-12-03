/**
 * [Strategy] 빈 강의실 정렬 방법
 *
 * 화면은 "어떤 정렬인지"만 고르고, 비교 방법은 전략 객체가 가집니다.
 * 가까운 순은 기준 위치(내 위치)가 있어야 해서 만들 때 위치를 받습니다.
 * 새 정렬을 더할 때 화면·검색 코드는 고치지 않습니다.
 */
import type { FreeRoom } from './findFreeRooms';

export type SortKey = 'longest' | 'nearest' | 'name';

export interface SortStrategy {
  readonly key: SortKey;
  readonly label: string;
  compare(a: FreeRoom, b: FreeRoom): number;
  /** 목록에 덧붙일 설명 (예: 거리) */
  describe?(room: FreeRoom): string;
}

const roomName = (r: FreeRoom) => `${r.building.name} ${r.room.room}`;
const byName = (a: FreeRoom, b: FreeRoom) => roomName(a).localeCompare(roomName(b), 'ko', { numeric: true });

/** 오래 비는 순: 비어 있는 구간이 긴 강의실 먼저 */
export const longestFreeFirst: SortStrategy = {
  key: 'longest',
  label: '오래 비는 순',
  compare: (a, b) => b.free.end - a.free.end || byName(a, b),
};

/** 이름순: 건물 → 호실 */
export const byRoomName: SortStrategy = {
  key: 'name',
  label: '이름순',
  compare: byName,
};

/** 두 지점 사이 거리(m). 캠퍼스 정도 거리에서는 평면 근사로 충분 */
export function distanceMeters([lng1, lat1]: readonly [number, number], [lng2, lat2]: readonly [number, number]): number {
  const rad = Math.PI / 180;
  const x = (lng2 - lng1) * rad * Math.cos(((lat1 + lat2) / 2) * rad);
  const y = (lat2 - lat1) * rad;
  return Math.sqrt(x * x + y * y) * 6_371_000;
}

/** 가까운 순: 기준 위치에서 건물 중심까지 거리 */
export function nearestFirst(origin: readonly [number, number]): SortStrategy {
  const distance = (r: FreeRoom) => distanceMeters(origin, r.building.center as [number, number]);
  return {
    key: 'nearest',
    label: '가까운 순',
    compare: (a, b) => distance(a) - distance(b) || byName(a, b),
    describe: (r) => {
      const m = distance(r);
      return m < 1000 ? `${Math.round(m / 10) * 10}m` : `${(m / 1000).toFixed(1)}km`;
    },
  };
}

export function sortRooms(rooms: readonly FreeRoom[], strategy: SortStrategy): FreeRoom[] {
  return [...rooms].sort((a, b) => strategy.compare(a, b));
}
