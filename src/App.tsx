import { useState } from 'react';
import { CampusMap } from './CampusMap';
import { SearchBox } from './SearchBox';
import type { Building } from './search/searchBuildings';
import buildingData from './data/campusBuildings.json';

const BUILDINGS = buildingData.buildings as Building[];

export function App() {
  const [selected, setSelected] = useState<Building | null>(null);

  return (
    <div className="app">
      <header className="header">
        <h1>전북대 빈 강의실</h1>
        <span className="subtitle">전주캠퍼스 · 비공식 학생 프로젝트</span>
      </header>
      <main className="map-area">
        <CampusMap selected={selected} />
        <SearchBox buildings={BUILDINGS} onSelect={setSelected} />
      </main>
    </div>
  );
}
