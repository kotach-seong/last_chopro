import { useState } from 'react';
import { isLocalMode } from '../auth';
import { ROOM_BY_ID } from '../data/rooms';
import { describeStatus, getRoomStatus, statusTone } from '../timetable/roomStatus';
import { reservationBlocksByRoom, useReservations } from '../reservations';
import { formatNow, useNow } from '../useNow';
import { MAX_FAVORITES, useFavorites } from './index';
import { FavoriteStar } from './FavoriteStar';

interface FavoritesPanelProps {
  /** 강의실을 누르면 그 건물 패널로 이동 */
  onOpenRoom: (roomId: string) => void;
  onClose: () => void;
}

/** ★ 내 강의실: 즐겨찾기한 강의실들이 지금 비었는지 한눈에 */
export function FavoritesPanel({ onOpenRoom, onClose }: FavoritesPanelProps) {
  const now = useNow();
  const favorites = useFavorites();
  const [error, setError] = useState<string | null>(null);
  const blocks = reservationBlocksByRoom(useReservations(), now);

  const rows = favorites.flatMap((roomId) => {
    const entry = ROOM_BY_ID.get(roomId);
    // 시간표가 바뀌어 없어진 강의실은 건너뜀
    return entry ? [{ roomId, label: `${entry.building.name} ${entry.room.room}호`, status: getRoomStatus(entry.room, now, blocks.get(roomId)) }] : [];
  });
  const emptyCount = rows.filter((r) => r.status.empty).length;

  return (
    <aside className="room-panel" aria-label="내 강의실">
      <header className="room-panel-header">
        <div>
          <h2>★ 내 강의실</h2>
          <p>
            {rows.length > 0 ? (
              <>
                {rows.length}곳 중 <strong>{emptyCount}곳 비어 있음</strong> · {formatNow(now)} 기준
              </>
            ) : (
              `최대 ${MAX_FAVORITES}곳까지 저장할 수 있습니다`
            )}
          </p>
        </div>
        <button type="button" className="close-button" onClick={onClose} aria-label="닫기">
          ×
        </button>
      </header>

      {error && (
        <p className="panel-error" role="alert">
          {error}
        </p>
      )}

      {rows.length === 0 ? (
        <p className="room-panel-empty">
          아직 즐겨찾기한 강의실이 없습니다.
          <br />
          지도에서 건물을 누른 뒤 강의실 오른쪽 ☆를 눌러 보세요.
        </p>
      ) : (
        <ul className="room-list">
          {rows.map((row) => (
            <li key={row.roomId} className={statusTone(row.status)}>
              <div className="room-line">
                <button type="button" className="room-row" onClick={() => onOpenRoom(row.roomId)}>
                  <span className="room-name">{row.label}</span>
                  <span className="room-status">{describeStatus(row.status)}</span>
                </button>
                <FavoriteStar roomId={row.roomId} label={row.label} active onError={setError} />
              </div>
            </li>
          ))}
        </ul>
      )}
      {isLocalMode && <p className="room-panel-note">로컬 모드: 즐겨찾기는 이 PC의 브라우저에만 저장됩니다.</p>}
    </aside>
  );
}
