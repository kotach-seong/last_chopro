/**
 * 건물을 고르면 그 건물의 강의실 목록과 "지금 비었는지"를 보여 주는 패널
 *
 * 처음 버전(커밋 fe539da)은 비었는지 계산까지 이 컴포넌트 안에 있었습니다.
 * 즐겨찾기 화면에서도 같은 계산이 필요해져 src/timetable/roomStatus.ts 로 분리했습니다.
 */
import { useEffect, useRef, useState } from 'react';
import type { Building } from './search/searchBuildings';
import type { TimetableRoom } from './timetable/types';
import { describeStatus, getRoomStatus, slotTime, statusTone, toDaySlot } from './timetable/roomStatus';
import { formatNow, useNow } from './useNow';
import { useAuth } from './auth';
import { useFavorites } from './favorites';
import { FavoriteStar } from './favorites/FavoriteStar';
import { reservationBlocksByRoom, useReservations } from './reservations';

interface RoomPanelProps {
  building: Building;
  rooms: readonly TimetableRoom[];
  /** 처음부터 펼쳐 둘 강의실 (내 강의실에서 눌러 들어온 경우) */
  focusRoomId?: string;
  /** 강의실 "사용 등록" 버튼 */
  onReserve: (roomId: string) => void;
  onClose: () => void;
}

const DAY_NAMES = ['월', '화', '수', '목', '금', '토', '일'];

export function RoomPanel({ building, rooms, focusRoomId, onReserve, onClose }: RoomPanelProps) {
  const now = useNow();
  const auth = useAuth();
  const favorites = useFavorites();
  const reservations = useReservations();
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

  const blocks = reservationBlocksByRoom(reservations, now);
  const rows = rooms
    .map((room) => ({
      room,
      label: showBuildingName ? `${room.building} ${room.room}` : `${room.room}호`,
      status: getRoomStatus(room, now, blocks.get(room.id)),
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
              <li key={row.room.id} ref={open ? focusRef : undefined} className={statusTone(row.status)}>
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
                          <li
                            key={i}
                            className={[c.source === 'reservation' ? 'reservation' : '', c.start <= currentSlot && currentSlot < c.end ? 'now' : ''].join(' ').trim() || undefined}
                          >
                            <span className="time">
                              {slotTime(c.start)}~{slotTime(c.end)}
                            </span>
                            <span>
                              {c.source === 'reservation' && <em className="reservation-tag">{c.tag}</em>}
                              {c.name}
                              {c.professor && <small> · {c.source === 'reservation' ? `${c.professor} (학생 등록)` : c.professor}</small>}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                    {signedIn && (
                      <button type="button" className="reserve-button" onClick={() => onReserve(row.room.id)}>
                        + 사용 등록 (동아리·특강 등)
                      </button>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {!signedIn && <p className="room-panel-hint">로그인하면 ☆ 즐겨찾기와 사용 등록(동아리·특강 등)을 할 수 있습니다.</p>}
      <p className="room-panel-note">수업은 수강편람 기준(휴강·보강·시험 미반영), 주황색은 학생이 직접 등록한 사용입니다.</p>
    </aside>
  );
}
