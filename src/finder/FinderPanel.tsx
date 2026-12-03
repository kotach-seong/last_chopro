import { useState } from 'react';
import { BUILDINGS, BUILDINGS_WITH_ROOMS, ROOM_BY_ID } from '../data/rooms';
import { useReservations } from '../reservations';
import { formatDateKey, slotLabel, toDateKey, upcomingDateKeys } from '../reservations/time';
import { toDaySlot } from '../timetable/roomStatus';
import { SLOTS_PER_DAY } from '../timetable/slots';
import { formatNow, useNow } from '../useNow';
import { findFreeRooms } from './findFreeRooms';
import { DURATION_OPTIONS, MAX_SEARCH_DAYS, RoomQueryBuilder, RoomQueryError, type RoomQuery } from './RoomQuery';
import { byRoomName, longestFreeFirst, nearestFirst, sortRooms, type SortKey, type SortStrategy } from './sortStrategies';

/** 찾기 조건. 패널을 닫았다 열어도 남도록 App이 들고 있음 */
export interface FinderConditions {
  date: string;
  /** 'now'면 오늘 지금 칸부터 */
  start: number | 'now';
  minSlots: number;
  buildingId: string | null;
  sort: SortKey;
  /** 가까운 순 기준 위치 [경도, 위도] */
  origin?: [number, number];
}

export function initialFinderConditions(now: Date): FinderConditions {
  return { date: toDateKey(now), start: 'now', minSlots: 2, buildingId: null, sort: 'longest' };
}

interface FinderPanelProps {
  conditions: FinderConditions;
  onChange: (conditions: FinderConditions) => void;
  onOpenRoom: (roomId: string) => void;
  onClose: () => void;
}

const PAGE = 30;
const SEARCHABLE_BUILDINGS = BUILDINGS.filter((b) => BUILDINGS_WITH_ROOMS.has(b.id)).sort((a, b) => a.name.localeCompare(b.name, 'ko', { numeric: true }));

const durationLabel = (slots: number) => {
  const h = Math.floor(slots / 2);
  return [h ? `${h}시간` : '', slots % 2 ? '30분' : ''].filter(Boolean).join(' ');
};

/** 조건 → 검색 조건 객체 (Builder). 잘못된 조건이면 이유 문구 */
function toQuery(c: FinderConditions, now: Date): { query?: RoomQuery; error?: string } {
  const builder = new RoomQueryBuilder(now).atLeast(c.minSlots).inBuilding(c.buildingId);
  if (c.start === 'now') builder.fromNow();
  else builder.on(c.date).from(c.start);
  try {
    return { query: builder.build() };
  } catch (e) {
    return { error: e instanceof RoomQueryError ? e.message : '조건을 다시 골라 주세요.' };
  }
}

function strategyFor(c: FinderConditions): SortStrategy {
  if (c.sort === 'nearest' && c.origin) return nearestFirst(c.origin);
  return c.sort === 'name' ? byRoomName : longestFreeFirst;
}

/** 조건에 맞는 빈 강의실을 건물 상관없이 모아 보기 */
export function FinderPanel({ conditions: c, onChange, onOpenRoom, onClose }: FinderPanelProps) {
  const now = useNow();
  const reservations = useReservations();
  const [limit, setLimit] = useState(PAGE);
  const [geo, setGeo] = useState<{ pending: boolean; error?: string }>({ pending: false });

  const set = (patch: Partial<FinderConditions>) => {
    setLimit(PAGE);
    onChange({ ...c, ...patch });
  };

  const { query, error } = toQuery(c, now);
  const strategy = strategyFor(c);
  const results = query ? sortRooms(findFreeRooms(query, ROOM_BY_ID.values(), reservations), strategy) : [];
  const today = toDateKey(now);
  const nowSlot = Math.min(Math.max(toDaySlot(now).slot, 0), SLOTS_PER_DAY - 1);

  function chooseSort(key: SortKey) {
    if (key !== 'nearest') {
      setGeo({ pending: false });
      set({ sort: key });
      return;
    }
    if (!('geolocation' in navigator)) {
      setGeo({ pending: false, error: '이 브라우저는 위치 확인을 지원하지 않습니다.' });
      return;
    }
    setGeo({ pending: true });
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setGeo({ pending: false });
        set({ sort: 'nearest', origin: [position.coords.longitude, position.coords.latitude] });
      },
      // 실패하면 정렬을 바꾸지 않고 이유를 알려 줌
      () => setGeo({ pending: false, error: '위치를 확인하지 못해 가까운 순으로 정렬할 수 없습니다. 브라우저의 위치 권한을 확인해 주세요.' }),
      { timeout: 10_000, maximumAge: 60_000 },
    );
  }

  return (
    <aside className="room-panel finder-panel" aria-label="빈 강의실 찾기">
      <header className="room-panel-header">
        <div>
          <h2>빈 강의실 찾기</h2>
          <p>수업과 학생 사용 등록을 함께 반영합니다</p>
        </div>
        <button type="button" className="close-button" onClick={onClose} aria-label="닫기">
          ×
        </button>
      </header>

      <div className="finder-form">
        <div className="form-row">
          <label className="form-field">
            <span>날짜</span>
            <select
              value={c.start === 'now' ? today : c.date}
              onChange={(e) => set({ date: e.target.value, start: c.start === 'now' ? nowSlot : c.start })}
            >
              {upcomingDateKeys(now, MAX_SEARCH_DAYS).map((d) => (
                <option key={d} value={d}>
                  {formatDateKey(d)}
                  {d === today ? ' 오늘' : ''}
                </option>
              ))}
            </select>
          </label>
          <label className="form-field">
            <span>시작</span>
            <select value={String(c.start)} onChange={(e) => set(e.target.value === 'now' ? { start: 'now', date: today } : { start: Number(e.target.value) })}>
              <option value="now">지금 ({formatNow(now).slice(2)})</option>
              {Array.from({ length: SLOTS_PER_DAY }, (_, s) => (
                <option key={s} value={s}>
                  {slotLabel(s)}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="form-row">
          <label className="form-field">
            <span>필요한 시간</span>
            <select value={c.minSlots} onChange={(e) => set({ minSlots: Number(e.target.value) })}>
              {DURATION_OPTIONS.map((slots) => (
                <option key={slots} value={slots}>
                  {durationLabel(slots)} 이상
                </option>
              ))}
            </select>
          </label>
          <label className="form-field">
            <span>건물</span>
            <select value={c.buildingId ?? ''} onChange={(e) => set({ buildingId: e.target.value || null })}>
              <option value="">전체 건물</option>
              {SEARCHABLE_BUILDINGS.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="sort-buttons" role="group" aria-label="정렬">
          {[longestFreeFirst, { key: 'nearest' as const, label: '가까운 순' }, byRoomName].map((s) => (
            <button key={s.key} type="button" aria-pressed={strategy.key === s.key} disabled={geo.pending} onClick={() => chooseSort(s.key)}>
              {s.key === 'nearest' && geo.pending ? '위치 확인 중…' : s.label}
            </button>
          ))}
        </div>
      </div>

      {(error || geo.error) && (
        <p className="panel-error" role="alert">
          {error ?? geo.error}
        </p>
      )}

      {query && (
        <>
          <p className="finder-count">
            <strong>{results.length}곳</strong> 비어 있음 · {formatDateKey(query.date)} {slotLabel(query.start)}부터 {durationLabel(query.minSlots)} 이상
          </p>
          {results.length === 0 ? (
            <p className="room-panel-empty">조건에 맞는 빈 강의실이 없습니다. 필요한 시간을 줄이거나 다른 시간을 골라 보세요.</p>
          ) : (
            <ul className="room-list finder-results">
              {results.slice(0, limit).map((r) => (
                <li key={r.room.id} className="empty">
                  <button type="button" className="room-row" onClick={() => onOpenRoom(r.room.id)}>
                    <span className="room-name">
                      {r.building.name} {r.room.room}호
                    </span>
                    <span className="room-status">
                      {slotLabel(r.free.start)}~{slotLabel(r.free.end)} 비어 있음 ({durationLabel(r.free.end - r.free.start)})
                      {strategy.describe && <em className="finder-distance"> · {strategy.describe(r)}</em>}
                    </span>
                  </button>
                </li>
              ))}
              {results.length > limit && (
                <li className="finder-more">
                  <button type="button" className="secondary-button" onClick={() => setLimit((n) => n + PAGE)}>
                    더 보기 ({results.length - limit}곳 남음)
                  </button>
                </li>
              )}
            </ul>
          )}
        </>
      )}
      <p className="room-panel-note">수강편람 기준이라 휴강·보강·시험·행사는 반영되지 않습니다. 거리는 건물 중심까지의 직선거리입니다.</p>
    </aside>
  );
}
