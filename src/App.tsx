import { useMemo, useState } from 'react';
import { CampusMap } from './CampusMap';
import { SearchBox } from './SearchBox';
import { RoomPanel } from './RoomPanel';
import { AuthArea } from './auth/AuthArea';
import { useAuth } from './auth';
import { FavoritesPanel } from './favorites/FavoritesPanel';
import { Landing } from './Landing';
import { toggleTheme, useTheme } from './theme';
import { FinderPanel, initialFinderConditions, type FinderConditions } from './finder/FinderPanel';
import { MyReservationsPanel } from './reservations/MyReservationsPanel';
import { ReservationDialog } from './reservations/ReservationDialog';
import { reservationBlocksByRoom, useReservations } from './reservations';
import type { Reservation } from './reservations/types';
import type { Building } from './search/searchBuildings';
import { BUILDINGS, BUILDINGS_WITH_ROOMS, ROOM_BY_ID, ROOMS_BY_BUILDING } from './data/rooms';
import { countEmptyRooms } from './timetable/roomStatus';
import { useNow } from './useNow';

/** 건물 패널이 아닌 목록 패널들 */
type ListPanel = 'finder' | 'favorites' | 'reservations';
/** 패널에 무엇을 보여 줄지. 목록에서 강의실을 눌러 들어오면 back으로 돌아갈 곳을 기억 */
type Panel = { type: 'building'; building: Building; focusRoomId?: string; back?: ListPanel } | { type: ListPanel } | null;
/** 사용 등록 창 (새 등록이면 reservation 없음) */
type DialogState = { roomId: string; reservation?: Reservation } | null;

const BACK_LABELS: Record<ListPanel, string> = { finder: '찾기 결과', favorites: '내 강의실', reservations: '내 사용 등록' };

/** 로그인해야 지도 화면에 들어감. 로그아웃하면 첫 화면으로 (지도 화면 상태도 함께 사라짐) */
export function App() {
  const auth = useAuth();
  if (auth.status === 'loading') return <div className="app-loading" aria-busy="true" />;
  if (auth.status === 'signedOut') return <Landing />;
  return <MainApp />;
}

function MainApp() {
  const [panel, setPanel] = useState<Panel>(null);
  const [dialog, setDialog] = useState<DialogState>(null);
  const [finder, setFinder] = useState<FinderConditions>(() => initialFinderConditions(new Date()));
  const theme = useTheme();
  const now = useNow();
  const reservations = useReservations();
  const blocks = useMemo(() => reservationBlocksByRoom(reservations, now), [reservations, now]);
  const emptyByBuilding = useMemo(() => {
    const counts = new Map<string, number>();
    for (const [id, rooms] of ROOMS_BY_BUILDING) {
      counts.set(id, countEmptyRooms(rooms, now, blocks).empty);
    }
    return counts;
  }, [now, blocks]);

  const selectBuilding = (building: Building) => setPanel({ type: 'building', building });
  const openRoom = (back: ListPanel) => (roomId: string) => {
    const entry = ROOM_BY_ID.get(roomId);
    if (entry) setPanel({ type: 'building', building: entry.building, focusRoomId: roomId, back });
  };

  const visiblePanel = panel;
  const visibleDialog = dialog;
  const selected = visiblePanel?.type === 'building' ? visiblePanel.building : null;

  return (
    <div className="app">
      <main className={`map-area${visiblePanel ? ' has-panel' : ''}`}>
        <div className="map-view">
          <CampusMap buildings={BUILDINGS} buildingsWithRooms={BUILDINGS_WITH_ROOMS} selected={selected} onSelect={selectBuilding} />
          {/* 헤더 대신 지도 위에 떠 있는 바: 이름 · 건물 검색 · 빈 강의실 찾기 · 내 메뉴 */}
          <header className="topbar">
            <h1 className="topbar-brand">
              <span className="brand-en">JBNU</span> <span className="brand-accent">빈강</span>
            </h1>
            <SearchBox buildings={BUILDINGS} emptyByBuilding={emptyByBuilding} onSelect={selectBuilding} />
            <button
              type="button"
              className={`finder-button${visiblePanel?.type === 'finder' ? ' active' : ''}`}
              aria-pressed={visiblePanel?.type === 'finder'}
              onClick={() => setPanel(visiblePanel?.type === 'finder' ? null : { type: 'finder' })}
            >
              <span className="finder-label-long">빈 강의실 </span>찾기
            </button>
            <AuthArea
              menuItems={[
                { label: '★ 내 강의실', onSelect: () => setPanel({ type: 'favorites' }) },
                { label: '📅 내 사용 등록', onSelect: () => setPanel({ type: 'reservations' }) },
                { label: theme === 'dark' ? '☀️ 낮 모드로 보기' : '🌙 야간 모드로 보기', onSelect: toggleTheme },
              ]}
            />
          </header>
        </div>
        {visiblePanel?.type === 'building' && (
          <RoomPanel
            building={visiblePanel.building}
            rooms={ROOMS_BY_BUILDING.get(visiblePanel.building.id) ?? []}
            now={now}
            blocks={blocks}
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
