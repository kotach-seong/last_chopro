/**
 * 건물을 고르면 그 건물의 강의실 목록과 "지금 비었는지"를 보여 주는 패널
 *
 * PLAN 3단계(첫 버전)라 일부러 단순하게 만들었습니다.
 * 화면 그리기와 "비었는지 계산"이 이 컴포넌트 안에 같이 있습니다.
 * → 나중에 구조 개선 단계에서 계산 규칙을 분리하고, 보고서의 "적용 전" 예시로 씁니다.
 */
import { useEffect, useState } from 'react';
import type { Building } from './search/searchBuildings';

export interface TimetableClass {
  name: string;
  professor: string;
  section: string;
  group: string;
  /** [요일(0=월), 시작 칸, 끝 칸(미포함)], 칸 0 = 08:00, 칸 하나 = 30분 */
  times: number[][];
}

export interface TimetableRoom {
  id: string;
  campus: string;
  building: string;
  room: string;
  classes: TimetableClass[];
}

interface RoomPanelProps {
  building: Building;
  rooms: readonly TimetableRoom[];
  onClose: () => void;
}

const DAY_NAMES = ['월', '화', '수', '목', '금', '토', '일'];

function slotToTime(slot: number): string {
  const minutes = 8 * 60 + slot * 30;
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

export function RoomPanel({ building, rooms, onClose }: RoomPanelProps) {
  const [now, setNow] = useState(() => new Date());
  const [openRoom, setOpenRoom] = useState<string | null>(null);

  // 1분마다 "지금"을 갱신
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);

  // 다른 건물을 고르면 펼친 강의실을 닫음
  useEffect(() => setOpenRoom(null), [building.id]);

  // 지금 요일(0=월)과 30분 칸 번호. 08:00 이전이면 음수
  const today = (now.getDay() + 6) % 7;
  const minutes = now.getHours() * 60 + now.getMinutes();
  const currentSlot = Math.floor((minutes - 8 * 60) / 30);
  const nowText = `${DAY_NAMES[today]} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  // 같은 지도 건물에 시간표 건물이 여러 개 묶여 있으면(예: 자연과학대학 1·2호관) 건물 이름도 같이 표시
  const showBuildingName = new Set(rooms.map((r) => r.building)).size > 1;

  const rows = rooms
    .map((room) => {
      // 오늘 수업만, 시작 시각 순으로
      const todayClasses = room.classes
        .flatMap((c) => c.times.filter(([day]) => day === today).map(([, start, end]) => ({ ...c, start, end })))
        .sort((a, b) => a.start - b.start);
      const current = todayClasses.find((c) => c.start <= currentSlot && currentSlot < c.end);
      const next = todayClasses.find((c) => c.start > currentSlot);
      let status: string;
      if (current) status = `수업 중 · ${current.name} ~${slotToTime(current.end)}`;
      else if (next) status = `비어 있음 · ${slotToTime(next.start)}까지`;
      else status = '비어 있음 · 오늘 남은 수업 없음';
      return {
        room,
        label: showBuildingName ? `${room.building} ${room.room}` : `${room.room}호`,
        empty: !current,
        status,
        todayClasses,
      };
    })
    .sort((a, b) => a.label.localeCompare(b.label, 'ko', { numeric: true }));

  const emptyCount = rows.filter((r) => r.empty).length;

  return (
    <aside className="room-panel" aria-label={`${building.name} 강의실`}>
      <header className="room-panel-header">
        <div>
          <h2>{building.name}</h2>
          {rows.length > 0 && (
            <p>
              강의실 {rows.length}개 중 <strong>{emptyCount}개 비어 있음</strong> · {nowText} 기준
            </p>
          )}
        </div>
        <button type="button" className="close-button" onClick={onClose} aria-label="닫기">
          ×
        </button>
      </header>

      {rows.length === 0 ? (
        <p className="room-panel-empty">이 건물은 시간표에 등록된 강의실이 없습니다.</p>
      ) : (
        <ul className="room-list">
          {rows.map((row) => {
            const open = openRoom === row.room.id;
            return (
              <li key={row.room.id} className={row.empty ? 'empty' : 'busy'}>
                <button type="button" className="room-row" aria-expanded={open} onClick={() => setOpenRoom(open ? null : row.room.id)}>
                  <span className="room-name">{row.label}</span>
                  <span className="room-status">{row.status}</span>
                </button>
                {open && (
                  <div className="room-detail">
                    <h3>오늘({DAY_NAMES[today]}) 시간표</h3>
                    {row.todayClasses.length === 0 ? (
                      <p>오늘은 수업이 없습니다.</p>
                    ) : (
                      <ul>
                        {row.todayClasses.map((c, i) => (
                          <li key={i} className={c.start <= currentSlot && currentSlot < c.end ? 'now' : undefined}>
                            <span className="time">
                              {slotToTime(c.start)}~{slotToTime(c.end)}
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
      <p className="room-panel-note">수강편람 기준이라 휴강·보강·시험·행사는 반영되지 않습니다.</p>
    </aside>
  );
}
