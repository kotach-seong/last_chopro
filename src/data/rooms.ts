/**
 * 지도 건물과 시간표 강의실을 이어 둔 색인 (앱 전체에서 함께 씀)
 */
import type { Building } from '../search/searchBuildings';
import { findMapBuilding } from '../timetable/buildingLinks';
import type { TimetableRoom } from '../timetable/types';
import buildingData from './campusBuildings.json';
import timetable from './timetable.json';

export const BUILDINGS = buildingData.buildings as Building[];

/** 지도 건물 id → 그 건물의 시간표 강의실들 (전주캠퍼스, 지도와 연결된 건물만) */
export const ROOMS_BY_BUILDING = new Map<string, TimetableRoom[]>();
/** 강의실 id → 강의실과 지도 건물 */
export const ROOM_BY_ID = new Map<string, { room: TimetableRoom; building: Building }>();

for (const room of timetable.rooms as TimetableRoom[]) {
  if (room.campus !== '전주') continue;
  const building = findMapBuilding(room.building, BUILDINGS);
  if (!building) continue;
  ROOMS_BY_BUILDING.set(building.id, [...(ROOMS_BY_BUILDING.get(building.id) ?? []), room]);
  ROOM_BY_ID.set(room.id, { room, building });
}

export const BUILDINGS_WITH_ROOMS: ReadonlySet<string> = new Set(ROOMS_BY_BUILDING.keys());
