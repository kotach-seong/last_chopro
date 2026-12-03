import { useEffect, useState, type FormEvent } from 'react';
import { ROOM_BY_ID } from '../data/rooms';
import { toDaySlot } from '../timetable/roomStatus';
import { useNow } from '../useNow';
import { reservationErrorMessage, reservationService, useReservations } from './index';
import { MAX_DAYS_AHEAD, MAX_SLOTS, TITLE_MAX } from './rules';
import { stateOf } from './states';
import { formatDateKey, slotLabel, SLOTS_PER_DAY, toDateKey, upcomingDateKeys, weekdayOf } from './time';
import { RESERVATION_KINDS, type Reservation, type ReservationDraft, type ReservationKind } from './types';

interface ReservationDialogProps {
  roomId: string;
  /** 있으면 수정, 없으면 새 등록 */
  reservation?: Reservation;
  onClose: () => void;
}

/** 새 등록 기본값: 오늘, 지금 진행 중인 30분 칸부터 1시간 (늦은 밤이면 내일 저녁 6시) */
function defaultDraft(roomId: string, now: Date): ReservationDraft {
  const slot = Math.max(0, toDaySlot(now).slot);
  if (slot >= SLOTS_PER_DAY - 1) {
    const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    return { roomId, kind: 'club', title: '', date: toDateKey(tomorrow), start: 20, end: 22 };
  }
  return { roomId, kind: 'club', title: '', date: toDateKey(now), start: slot, end: Math.min(slot + 2, SLOTS_PER_DAY) };
}

const range = (from: number, to: number) => Array.from({ length: Math.max(0, to - from) }, (_, i) => from + i);

/** 비정기 사용 등록·수정 창 */
export function ReservationDialog({ roomId, reservation, onClose }: ReservationDialogProps) {
  const now = useNow();
  const all = useReservations();
  const [draft, setDraft] = useState<ReservationDraft>(() => (reservation ? { ...reservation } : defaultDraft(roomId, now)));
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const entry = ROOM_BY_ID.get(draft.roomId);
  const roomLabel = entry ? `${entry.building.name} ${entry.room.room}호` : draft.roomId;
  // 이미 시작한 등록은 제목·종류·끝 시각만 바꿀 수 있음 (State 규칙과 같게 화면도 막음)
  const started = reservation ? stateOf(reservation, now).status === 'active' : false;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !pending) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, pending]);

  function update<K extends keyof ReservationDraft>(field: K, value: ReservationDraft[K]) {
    setError(null);
    setDraft((d) => {
      const next = { ...d, [field]: value };
      // 시작을 옮기면 끝이 범위를 벗어나지 않게 맞춤
      if (field === 'start' && (next.end <= next.start || next.end - next.start > MAX_SLOTS)) {
        next.end = Math.min(next.start + 2, SLOTS_PER_DAY);
      }
      return next;
    });
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError(null);
    try {
      if (reservation) await reservationService.update(reservation.id, draft);
      else await reservationService.create(draft);
      onClose(); // 저장에 성공했을 때만 닫음
    } catch (e) {
      setError(reservationErrorMessage(e));
    } finally {
      setPending(false);
    }
  }

  const dates = upcomingDateKeys(now, MAX_DAYS_AHEAD);
  if (!dates.includes(draft.date)) dates.unshift(draft.date);
  const endOptions = started ? range(draft.start + 1, reservation!.end + 1) : range(draft.start + 1, Math.min(draft.start + MAX_SLOTS, SLOTS_PER_DAY) + 1);

  // 고른 날짜에 이 강의실의 다른 일정 (수업 + 다른 사용 등록)
  const day = weekdayOf(draft.date);
  const schedule = [
    ...(entry?.room.classes ?? []).flatMap((c) =>
      c.times.filter(([d]) => d === day).map(([, start, end]) => ({ key: `c-${c.name}-${start}`, start, end, text: `수업 · ${c.name}` })),
    ),
    ...all
      .filter((r) => r.roomId === draft.roomId && r.date === draft.date && !r.cancelledAt && r.id !== reservation?.id)
      .map((r) => ({ key: r.id, start: r.start, end: r.end, text: `${RESERVATION_KINDS[r.kind]} · ${r.title}` })),
  ].sort((a, b) => a.start - b.start);

  return (
    <div className="dialog-backdrop" onMouseDown={(e) => e.target === e.currentTarget && !pending && onClose()}>
      <div className="dialog reservation-dialog" role="dialog" aria-modal="true" aria-labelledby="reservation-dialog-title">
        <header className="dialog-header">
          <h2 id="reservation-dialog-title">{reservation ? '사용 등록 수정' : '사용 등록'}</h2>
          <button type="button" className="close-button" onClick={onClose} disabled={pending} aria-label="닫기">
            ×
          </button>
        </header>
        <p className="reservation-room">{roomLabel}</p>

        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          <label className="form-field">
            <span>종류</span>
            <select value={draft.kind} onChange={(e) => update('kind', e.target.value as ReservationKind)} disabled={pending}>
              {Object.entries(RESERVATION_KINDS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="form-field">
            <span>제목</span>
            <input
              value={draft.title}
              onChange={(e) => update('title', e.target.value)}
              placeholder="예: 코딩동아리 정기 모임"
              maxLength={TITLE_MAX + 10}
              disabled={pending}
              autoFocus
            />
          </label>
          <label className="form-field">
            <span>날짜</span>
            <select value={draft.date} onChange={(e) => update('date', e.target.value)} disabled={pending || started}>
              {dates.map((d) => (
                <option key={d} value={d}>
                  {formatDateKey(d)}
                  {d === toDateKey(now) ? ' 오늘' : ''}
                </option>
              ))}
            </select>
          </label>
          <div className="form-row">
            <label className="form-field">
              <span>시작</span>
              <select value={draft.start} onChange={(e) => update('start', Number(e.target.value))} disabled={pending || started}>
                {range(0, SLOTS_PER_DAY).map((s) => (
                  <option key={s} value={s}>
                    {slotLabel(s)}
                  </option>
                ))}
              </select>
            </label>
            <label className="form-field">
              <span>끝 (최대 {MAX_SLOTS / 2}시간)</span>
              <select value={draft.end} onChange={(e) => update('end', Number(e.target.value))} disabled={pending}>
                {endOptions.map((s) => (
                  <option key={s} value={s}>
                    {slotLabel(s)}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="reservation-schedule">
            <strong>{formatDateKey(draft.date)} 이 강의실 일정</strong>
            {schedule.length === 0 ? (
              <p>등록된 일정이 없습니다.</p>
            ) : (
              <ul>
                {schedule.map((s) => (
                  <li key={s.key} className={s.start < draft.end && draft.start < s.end ? 'overlap' : undefined}>
                    <span className="time">
                      {slotLabel(s.start)}~{slotLabel(s.end)}
                    </span>
                    {s.text}
                  </li>
                ))}
              </ul>
            )}
          </div>

          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}

          <button type="submit" className="primary-button" disabled={pending}>
            {pending ? '저장 중…' : reservation ? '수정하기' : '등록하기'}
          </button>
        </form>
        <p className="dialog-note">학생이 직접 등록하는 정보이며 학교 공식 강의실 예약이 아닙니다.</p>
      </div>
    </div>
  );
}
