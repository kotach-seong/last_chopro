import { useState } from 'react';
import { CampusMap } from './CampusMap';
import { SearchBox } from './SearchBox';
import { RoomPanel } from './RoomPanel';
import { AuthArea } from './auth/AuthArea';
import { useAuth } from './auth';
import { FavoritesPanel } from './favorites/FavoritesPanel';
import { FinderPanel, initialFinderConditions, type FinderConditions } from './finder/FinderPanel';
import { MyReservationsPanel } from './reservations/MyReservationsPanel';
import { ReservationDialog } from './reservations/ReservationDialog';
import type { Reservation } from './reservations/types';
import type { Building } from './search/searchBuildings';
import { BUILDINGS, BUILDINGS_WITH_ROOMS, ROOM_BY_ID, ROOMS_BY_BUILDING } from './data/rooms';

/** 건물 패널이 아닌 목록 패널들 */
type ListPanel = 'finder' | 'favorites' | 'reservations';
/** 오른쪽 패널에 무엇을 보여 줄지. 목록에서 강의실을 눌러 들어오면 back으로 돌아갈 곳을 기억 */
type Panel = { type: 'building'; building: Building; focusRoomId?: string; back?: ListPanel } | { type: ListPanel } | null;
/** 사용 등록 창 (새 등록이면 reservation 없음) */
type DialogState = { roomId: string; reservation?: Reservation } | null;

const LOGIN_ONLY: readonly string[] = ['favorites', 'reservations'];
const BACK_LABELS: Record<ListPanel, string> = { finder: '찾기 결과', favorites: '내 강의실', reservations: '내 사용 등록' };

export function App() {
  const auth = useAuth();
  const [panel, setPanel] = useState<Panel>(null);
  const [dialog, setDialog] = useState<DialogState>(null);
  const [finder, setFinder] = useState<FinderConditions>(() => initialFinderConditions(new Date()));
  const signedIn = auth.status === 'signedIn';

  const selectBuilding = (building: Building) => setPanel({ type: 'building', building });
  const openRoom = (back: ListPanel) => (roomId: string) => {
    const entry = ROOM_BY_ID.get(roomId);
    if (entry) setPanel({ type: 'building', building: entry.building, focusRoomId: roomId, back });
  };

  // 로그아웃하면 로그인 전용 패널과 등록 창은 닫힘
  const hidden = !signedIn && panel !== null && (LOGIN_ONLY.includes(panel.type) || (panel.type === 'building' && LOGIN_ONLY.includes(panel.back ?? '')));
  const visiblePanel = hidden ? null : panel;
  const visibleDialog = signedIn ? dialog : null;
  const selected = visiblePanel?.type === 'building' ? visiblePanel.building : null;

  return (
    <div className="app">
      <header className="header">
        <h1>전북대 빈 강의실</h1>
        <span className="subtitle">전주캠퍼스 · 비공식 학생 프로젝트</span>
        <button
          type="button"
          className={`finder-button${visiblePanel?.type === 'finder' ? ' active' : ''}`}
          onClick={() => setPanel(visiblePanel?.type === 'finder' ? null : { type: 'finder' })}
        >
          🔍 빈 강의실 찾기
        </button>
        <AuthArea
          menuItems={[
            { label: '★ 내 강의실', onSelect: () => setPanel({ type: 'favorites' }) },
            { label: '📅 내 사용 등록', onSelect: () => setPanel({ type: 'reservations' }) },
          ]}
        />
      </header>
      <main className="map-area">
        <CampusMap buildings={BUILDINGS} buildingsWithRooms={BUILDINGS_WITH_ROOMS} selected={selected} onSelect={selectBuilding} />
        <SearchBox buildings={BUILDINGS} onSelect={selectBuilding} />
        {visiblePanel?.type === 'building' && (
          <RoomPanel
            building={visiblePanel.building}
            rooms={ROOMS_BY_BUILDING.get(visiblePanel.building.id) ?? []}
            focusRoomId={visiblePanel.focusRoomId}
            back={visiblePanel.back && { label: BACK_LABELS[visiblePanel.back], onBack: () => setPanel({ type: visiblePanel.back! }) }}
            onReserve={(roomId) => setDialog({ roomId })}
            onClose={() => setPanel(null)}
          />
        )}
        {visiblePanel?.type === 'finder' && (
          <FinderPanel conditions={finder} onChange={setFinder} onOpenRoom={openRoom('finder')} onClose={() => setPanel(null)} />
        )}
        {visiblePanel?.type === 'favorites' && <FavoritesPanel onOpenRoom={openRoom('favorites')} onClose={() => setPanel(null)} />}
        {visiblePanel?.type === 'reservations' && (
          <MyReservationsPanel
            onEdit={(reservation) => setDialog({ roomId: reservation.roomId, reservation })}
            onOpenRoom={openRoom('reservations')}
            onClose={() => setPanel(null)}
          />
        )}
        {visibleDialog && <ReservationDialog roomId={visibleDialog.roomId} reservation={visibleDialog.reservation} onClose={() => setDialog(null)} />}
      </main>
    </div>
  );
}
