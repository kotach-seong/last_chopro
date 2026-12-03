/**
 * 건물을 고르면 그 건물의 강의실 목록과 "지금 비었는지"를 보여 주는 패널
 *
 * 처음 버전(커밋 fe539da)은 비었는지 계산까지 이 컴포넌트 안에 있었습니다.
 * 즐겨찾기 화면에서도 같은 계산이 필요해져 src/timetable/roomStatus.ts 로 분리했습니다.
 */
import { useEffect, useRef, useState } from 'react';
import type { Building } from './search/searchBuildings';
import type { TimetableRoom } from './timetable/types';
import { describeStatus, getRoomStatus, slotTime, toDaySlot } from './timetable/roomStatus';
import { formatNow, useNow } from './useNow';
import { useAuth } from './auth';
import { useFavorites } from './favorites';
import { FavoriteStar } from './favorites/FavoriteStar';

interface RoomPanelProps {
  building: Building;
  rooms: readonly TimetableRoom[];
  /** 처음부터 펼쳐 둘 강의실 (내 강의실에서 눌러 들어온 경우) */
  focusRoomId?: string;
  onClose: () => void;
}

const DAY_NAMES = ['월', '화', '수', '목', '금', '토', '일'];

export function RoomPanel({ building, rooms, focusRoomId, onClose }: RoomPanelProps) {
  const now = useNow();
  const auth = useAuth();
  const favorites = useFavorites();
  const [openRoom, setOpenRoom] = useState<string | null>(focusRoomId ?? null);
  const [error, setError] = useState<string | null>(null);
  const focusRef = useRef<HTMLLIElement>(null);

  // 다른 건물·강의실로 바뀌면 펼친 강의실을 다시 정하고 그 줄로 스크롤
  useEffect(() => {
    setOpenRoom(focusRoomId ?? null);
    setError(null);
  }, [building.id, focusRoomId]);
  // 최근 브라우저는 scrollIntoView가 Promise를 돌려주므로 중괄호로 감싸 effect가 아무것도 반환하지 않게 함
  useEffect(() => {
    focusRef.current?.scrollIntoView({ block: 'nearest' });
  }, [openRoom]);

  const { day: today, slot: currentSlot } = toDaySlot(now);
  const signedIn = auth.status === 'signedIn';

  // 같은 지도 건물에 시간표 건물이 여러 개 묶여 있으면(예: 자연과학대학 1·2호관) 건물 이름도 같이 표시
  const showBuildingName = new Set(rooms.map((r) => r.building)).size > 1;

  const rows = rooms
    .map((room) => ({
      room,
      label: showBuildingName ? `${room.building} ${room.room}` : `${room.room}호`,
      status: getRoomStatus(room, now),
    }))
    .sort((a, b) => a.label.localeCompare(b.label, 'ko', { numeric: true }));

  const emptyCount = rows.filter((r) => r.status.empty).length;

  return (
    <aside className="room-panel" aria-label={`${building.name} 강의실`}>
      <header className="room-panel-header">
        <div>
          <h2>{building.name}</h2>
          {rows.length > 0 && (
            <p>
              강의실 {rows.length}개 중 <strong>{emptyCount}개 비어 있음</strong> · {formatNow(now)} 기준
            </p>
          )}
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
        <p className="room-panel-empty">이 건물은 시간표에 등록된 강의실이 없습니다.</p>
      ) : (
        <ul className="room-list">
          {rows.map((row) => {
            const open = openRoom === row.room.id;
            return (
              <li key={row.room.id} ref={open ? focusRef : undefined} className={row.status.empty ? 'empty' : 'busy'}>
                <div className="room-line">
                  <button type="button" className="room-row" aria-expanded={open} onClick={() => setOpenRoom(open ? null : row.room.id)}>
                    <span className="room-name">{row.label}</span>
                    <span className="room-status">{describeStatus(row.status)}</span>
                  </button>
                  {signedIn && (
                    <FavoriteStar roomId={row.room.id} label={`${building.name} ${row.label}`} active={favorites.includes(row.room.id)} onError={setError} />
                  )}
                </div>
                {open && (
                  <div className="room-detail">
                    <h3>오늘({DAY_NAMES[today]}) 시간표</h3>
                    {row.status.today.length === 0 ? (
                      <p>오늘은 수업이 없습니다.</p>
                    ) : (
                      <ul>
                        {row.status.today.map((c, i) => (
                          <li key={i} className={c.start <= currentSlot && currentSlot < c.end ? 'now' : undefined}>
                            <span className="time">
                              {slotTime(c.start)}~{slotTime(c.end)}
                            </span>
                            <span>
                              {c.name}
                              {c.professor && <small> · {c.professor}</small>}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {!signedIn && <p className="room-panel-hint">로그인하면 ☆를 눌러 강의실을 즐겨찾기할 수 있습니다.</p>}
      <p className="room-panel-note">수강편람 기준이라 휴강·보강·시험·행사는 반영되지 않습니다.</p>
    </aside>
  );
}
