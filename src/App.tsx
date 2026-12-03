import { useState } from 'react';
import { CampusMap } from './CampusMap';
import { SearchBox } from './SearchBox';
import { RoomPanel, type TimetableRoom } from './RoomPanel';
import { AuthArea } from './auth/AuthArea';
import type { Building } from './search/searchBuildings';
import { findMapBuilding } from './timetable/buildingLinks';
import buildingData from './data/campusBuildings.json';
import timetable from './data/timetable.json';

const BUILDINGS = buildingData.buildings as Building[];

/** 지도 건물 id → 그 건물의 시간표 강의실들 (전주캠퍼스만) */
const ROOMS_BY_BUILDING = new Map<string, TimetableRoom[]>();
for (const room of timetable.rooms as TimetableRoom[]) {
  if (room.campus !== '전주') continue;
  const building = findMapBuilding(room.building, BUILDINGS);
  if (!building) continue;
  ROOMS_BY_BUILDING.set(building.id, [...(ROOMS_BY_BUILDING.get(building.id) ?? []), room]);
}
const BUILDINGS_WITH_ROOMS: ReadonlySet<string> = new Set(ROOMS_BY_BUILDING.keys());

export function App() {
  const [selected, setSelected] = useState<Building | null>(null);

  return (
    <div className="app">
      <header className="header">
        <h1>전북대 빈 강의실</h1>
        <span className="subtitle">전주캠퍼스 · 비공식 학생 프로젝트</span>
        <AuthArea />
      </header>
      <main className="map-area">
        <CampusMap buildings={BUILDINGS} buildingsWithRooms={BUILDINGS_WITH_ROOMS} selected={selected} onSelect={setSelected} />
        <SearchBox buildings={BUILDINGS} onSelect={setSelected} />
        {selected && <RoomPanel building={selected} rooms={ROOMS_BY_BUILDING.get(selected.id) ?? []} onClose={() => setSelected(null)} />}
      </main>
    </div>
  );
}
