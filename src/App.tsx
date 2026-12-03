import { useState } from 'react';
import { CampusMap } from './CampusMap';
import { SearchBox } from './SearchBox';
import { RoomPanel } from './RoomPanel';
import { AuthArea } from './auth/AuthArea';
import { useAuth } from './auth';
import { FavoritesPanel } from './favorites/FavoritesPanel';
import type { Building } from './search/searchBuildings';
import { BUILDINGS, BUILDINGS_WITH_ROOMS, ROOM_BY_ID, ROOMS_BY_BUILDING } from './data/rooms';

/** 오른쪽 패널에 무엇을 보여 줄지 */
type Panel = { type: 'building'; building: Building; focusRoomId?: string } | { type: 'favorites' } | null;

export function App() {
  const auth = useAuth();
  const [panel, setPanel] = useState<Panel>(null);
  const signedIn = auth.status === 'signedIn';

  const selectBuilding = (building: Building) => setPanel({ type: 'building', building });
  const openRoom = (roomId: string) => {
    const entry = ROOM_BY_ID.get(roomId);
    if (entry) setPanel({ type: 'building', building: entry.building, focusRoomId: roomId });
  };

  // 로그아웃하면 '내 강의실' 패널은 닫힘
  const visiblePanel = panel?.type === 'favorites' && !signedIn ? null : panel;
  const selected = visiblePanel?.type === 'building' ? visiblePanel.building : null;

  return (
    <div className="app">
      <header className="header">
        <h1>전북대 빈 강의실</h1>
        <span className="subtitle">전주캠퍼스 · 비공식 학생 프로젝트</span>
        <div className="header-actions">
          {signedIn && (
            <button
              type="button"
              className={`secondary-button favorites-button${visiblePanel?.type === 'favorites' ? ' active' : ''}`}
              onClick={() => setPanel(visiblePanel?.type === 'favorites' ? null : { type: 'favorites' })}
            >
              ★ 내 강의실
            </button>
          )}
          <AuthArea />
        </div>
      </header>
      <main className="map-area">
        <CampusMap buildings={BUILDINGS} buildingsWithRooms={BUILDINGS_WITH_ROOMS} selected={selected} onSelect={selectBuilding} />
        <SearchBox buildings={BUILDINGS} onSelect={selectBuilding} />
        {visiblePanel?.type === 'building' && (
          <RoomPanel
            building={visiblePanel.building}
            rooms={ROOMS_BY_BUILDING.get(visiblePanel.building.id) ?? []}
            focusRoomId={visiblePanel.focusRoomId}
            onClose={() => setPanel(null)}
          />
        )}
        {visiblePanel?.type === 'favorites' && <FavoritesPanel onOpenRoom={openRoom} onClose={() => setPanel(null)} />}
      </main>
    </div>
  );
}
