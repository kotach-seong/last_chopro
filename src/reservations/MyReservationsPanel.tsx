import { useState } from 'react';
import { useAuth } from '../auth';
import { ROOM_BY_ID } from '../data/rooms';
import { useNow } from '../useNow';
import { reservationErrorMessage, reservationService, useReservations } from './index';
import { MAX_UPCOMING_PER_USER } from './rules';
import { stateOf, type ReservationState } from './states';
import { formatDateKey, slotLabel, slotToDate } from './time';
import { RESERVATION_KINDS, type Reservation } from './types';

interface MyReservationsPanelProps {
  onEdit: (reservation: Reservation) => void;
  onOpenRoom: (roomId: string) => void;
  onClose: () => void;
}

const roomLabel = (roomId: string) => {
  const entry = ROOM_BY_ID.get(roomId);
  return entry ? `${entry.building.name} ${entry.room.room}호` : roomId;
};

/** 내 사용 등록: 예정·진행 중인 것은 수정·취소·일찍 끝내기, 지난 것은 기록으로 */
export function MyReservationsPanel({ onEdit, onOpenRoom, onClose }: MyReservationsPanelProps) {
  const now = useNow();
  const auth = useAuth();
  const all = useReservations();
  const [error, setError] = useState<string | null>(null);
  const [confirmCancel, setConfirmCancel] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);

  const uid = auth.status === 'signedIn' ? auth.user.uid : null;
  const mine = all.filter((r) => r.ownerId === uid).map((r) => ({ reservation: r, state: stateOf(r, now) }));
  const open = mine
    .filter((m) => m.state.status === 'upcoming' || m.state.status === 'active')
    .sort((a, b) => slotToDate(a.reservation.date, a.reservation.start).getTime() - slotToDate(b.reservation.date, b.reservation.start).getTime());
  const past = mine
    .filter((m) => m.state.status === 'ended' || m.state.status === 'cancelled')
    .sort((a, b) => slotToDate(b.reservation.date, b.reservation.start).getTime() - slotToDate(a.reservation.date, a.reservation.start).getTime());

  async function run(id: string, action: () => Promise<unknown>) {
    setPending(id);
    setError(null);
    try {
      await action();
      setConfirmCancel(null);
    } catch (e) {
      setError(reservationErrorMessage(e));
    } finally {
      setPending(null);
    }
  }

  const item = ({ reservation: r, state }: { reservation: Reservation; state: ReservationState }) => (
    <li key={r.id} className={`reservation-item ${state.status}`}>
      <div className="reservation-item-head">
        <span className={`reservation-badge ${state.status}`}>{state.label}</span>
        <strong>{r.title}</strong>
      </div>
      <button type="button" className="link-button" onClick={() => onOpenRoom(r.roomId)}>
        {roomLabel(r.roomId)}
      </button>
      <div className="reservation-item-meta">
        {formatDateKey(r.date)} {slotLabel(r.start)}~{slotLabel(r.end)} · {RESERVATION_KINDS[r.kind]}
      </div>
      {(state.canEdit || state.canCancel || state.canEndEarly) && (
        <div className="reservation-actions">
          {confirmCancel === r.id ? (
            <>
              <span>정말 취소할까요?</span>
              <button type="button" className="danger-button" disabled={pending === r.id} onClick={() => run(r.id, () => reservationService.cancel(r.id))}>
                취소하기
              </button>
              <button type="button" className="secondary-button" onClick={() => setConfirmCancel(null)}>
                아니요
              </button>
            </>
          ) : (
            <>
              {state.canEdit && (
                <button type="button" className="secondary-button" disabled={pending === r.id} onClick={() => onEdit(r)}>
                  수정
                </button>
              )}
              {state.canEndEarly && (
                <button type="button" className="secondary-button" disabled={pending === r.id} onClick={() => run(r.id, () => reservationService.endEarly(r.id))}>
                  일찍 끝내기
                </button>
              )}
              {state.canCancel && (
                <button type="button" className="secondary-button" disabled={pending === r.id} onClick={() => setConfirmCancel(r.id)}>
                  취소
                </button>
              )}
            </>
          )}
        </div>
      )}
    </li>
  );

  return (
    <aside className="room-panel" aria-label="내 사용 등록">
      <header className="room-panel-header">
        <div>
          <h2>내 사용 등록</h2>
          <p>
            예정 {open.length}/{MAX_UPCOMING_PER_USER}건 · 지도에서 강의실을 펼친 뒤 "사용 등록"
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

      <div className="reservation-scroll">
        <h3 className="reservation-section">예정·진행 중</h3>
        {open.length === 0 ? <p className="room-panel-empty">예정된 사용 등록이 없습니다.</p> : <ul className="reservation-list">{open.map(item)}</ul>}

        <h3 className="reservation-section">지난 기록</h3>
        {past.length === 0 ? <p className="room-panel-empty">지난 기록이 없습니다.</p> : <ul className="reservation-list">{past.map(item)}</ul>}
      </div>
      <p className="room-panel-note">취소한 등록은 지우지 않고 '취소됨'으로 남겨 둡니다. 누가 언제 강의실을 잡았다 풀었는지 확인할 수 있게 하기 위해서입니다.</p>
    </aside>
  );
}
