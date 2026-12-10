/**
 * 건물을 고르면 그 건물의 강의실 목록과 "지금 비었는지"를 보여 주는 패널
 *
 * 처음 버전(커밋 fe539da)은 비었는지 계산까지 이 컴포넌트 안에 있었습니다.
 * 즐겨찾기 화면에서도 같은 계산이 필요해져 src/timetable/roomStatus.ts 로 분리했습니다.
 */
import { useEffect, useRef, useState } from 'react';
import type { Building } from './search/searchBuildings';
import type { TimetableRoom } from './timetable/types';
import { describeStatus, getRoomStatus, slotTime, statusTone, toDaySlot, type ClassBlock, type RoomStatus } from './timetable/roomStatus';
import { formatNow } from './useNow';
import { useAuth } from './auth';
import { useFavorites } from './favorites';
import { FavoriteStar } from './favorites/FavoriteStar';
import { buildRoomTree, RoomGroup, type RoomLeaf } from './timetable/roomTree';

interface RoomPanelProps {
  building: Building;
  rooms: readonly TimetableRoom[];
  now: Date;
  blocks: ReadonlyMap<string, readonly ClassBlock[]>;
  /** 처음부터 펼쳐 둘 강의실 (내 강의실에서 눌러 들어온 경우) */
  focusRoomId?: string;
  /** 목록(찾기 결과·내 강의실 등)에서 들어왔으면 돌아가기 버튼 */
  back?: { label: string; onBack: () => void };
  /** 강의실 "사용 등록" 버튼 */
  onReserve: (roomId: string) => void;
  onClose: () => void;
}

const DAY_NAMES = ['월', '화', '수', '목', '금', '토', '일'];

interface Row {
  room: TimetableRoom;
  label: string;
  status: RoomStatus;
}

export function RoomPanel({ building, rooms, now, blocks, focusRoomId, back, onReserve, onClose }: RoomPanelProps) {
  const auth = useAuth();
  const favorites = useFavorites();
  const [openRoom, setOpenRoom] = useState<string | null>(focusRoomId ?? null);
  const [onlyEmpty, setOnlyEmpty] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** 접어 둔 층·건물 묶음 */
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  const focusRef = useRef<HTMLLIElement>(null);

  // 다른 건물·강의실로 바뀌면 펼친 강의실을 다시 정하고 그 줄로 스크롤
  useEffect(() => {
    setOpenRoom(focusRoomId ?? null);
    setOnlyEmpty(false);
    setError(null);
    setCollapsed(new Set());
  }, [building.id, focusRoomId]);
  // 최근 브라우저는 scrollIntoView가 Promise를 돌려주므로 중괄호로 감싸 effect가 아무것도 반환하지 않게 함
  useEffect(() => {
    focusRef.current?.scrollIntoView({ block: 'nearest' });
  }, [openRoom]);

  const { day: today, slot: currentSlot } = toDaySlot(now);
  const signedIn = auth.status === 'signedIn';

  const rows: Row[] = rooms.map((room) => ({ room, label: `${room.room}호`, status: getRoomStatus(room, now, blocks.get(room.id)) }));

  // 건물 → (시간표 건물) → 층 → 강의실 (Composite). 개수는 어느 단계든 summary()로
  const tree = buildRoomTree(building.name, rows, {
    building: (r) => r.room.building,
    room: (r) => r.room.room,
    key: (r) => r.room.id,
    label: (r) => r.label,
    empty: (r) => r.status.empty,
  });
  const total = tree.summary();
  const isVisible = (node: RoomGroup<Row> | RoomLeaf<Row>) => !onlyEmpty || node.summary().empty > 0;

  const toggleGroup = (key: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  function renderRoom(leaf: RoomLeaf<Row>) {
    const row = leaf.item;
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
  }

  const renderGroup = (group: RoomGroup<Row>) => {
    const { total: count, empty } = group.summary();
    const isCollapsed = collapsed.has(group.key);
    return (
      <li key={group.key} className="room-group">
        <button type="button" className="group-header" aria-expanded={!isCollapsed} onClick={() => toggleGroup(group.key)}>
          <span className="group-caret" aria-hidden="true">
            {isCollapsed ? '▸' : '▾'}
          </span>
          <span className="group-label">{group.label}</span>
          <span className="group-count">
            {count}개 중 <strong>{empty}개</strong> 비어 있음
          </span>
        </button>
        {!isCollapsed && <ul className="room-sublist">{group.children.filter(isVisible).map((child) => (child instanceof RoomGroup ? renderGroup(child) : renderRoom(child)))}</ul>}
      </li>
    );
  };

  return (
    <aside className="room-panel building-panel" aria-label={`${building.name} 강의실`}>
      <header className="room-panel-header">
        <div>
          {back && (
            <button type="button" className="back-button" onClick={back.onBack}>
              ← {back.label}
            </button>
          )}
          <h2>{building.name}</h2>
          {total.total > 0 && (
            <p>
              <strong>빈 강의실 {total.empty}곳</strong> · 전체 {total.total}곳 · {formatNow(now)} 기준
            </p>
          )}
        </div>
        <button type="button" className="close-button" onClick={onClose} aria-label="닫기">
          ×
        </button>
      </header>

      {total.total > 0 && (
        <div className="room-filters" role="group" aria-label="강의실 표시">
          <button type="button" aria-pressed={!onlyEmpty} onClick={() => setOnlyEmpty(false)}>전체</button>
          <button type="button" aria-pressed={onlyEmpty} onClick={() => setOnlyEmpty(true)}>빈 강의실만</button>
        </div>
      )}

      {error && (
        <p className="panel-error" role="alert">
          {error}
        </p>
      )}

      {total.total === 0 ? (
        <p className="room-panel-empty">이 건물은 시간표에 등록된 강의실이 없습니다.</p>
      ) : onlyEmpty && total.empty === 0 ? (
        <p className="room-panel-empty">지금 비어 있는 강의실이 없습니다.</p>
      ) : (
        <ul className="room-list">
          {tree.children.filter(isVisible).map((child) => (child instanceof RoomGroup ? renderGroup(child) : renderRoom(child)))}
        </ul>
      )}
      {!signedIn && <p className="room-panel-hint">로그인하면 ☆ 즐겨찾기와 사용 등록(동아리·특강 등)을 할 수 있습니다.</p>}
      <p className="room-panel-note">수업은 수강편람 기준(휴강·보강·시험 미반영), 주황색은 학생이 직접 등록한 사용입니다.</p>
    </aside>
  );
}
