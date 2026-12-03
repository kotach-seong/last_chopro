/**
 * [State] 사용 등록의 상태별로 할 수 있는 일
 *
 *   예정 ──(시작 시각)──▶ 진행 중 ──(끝 시각)──▶ 종료
 *    │                     │
 *    └─ 취소 ─▶ 취소됨      └─ 일찍 끝내기 ─▶ 종료
 *
 * 상태는 저장하지 않고 시각과 cancelledAt으로 그때그때 정합니다 (끝 시각이 지나면 자동 종료).
 * "이 상태에서 수정해도 되나?" 같은 if 문이 화면·서비스 곳곳에 흩어지지 않도록
 * 상태마다 객체 하나가 허용 여부와 바뀐 결과를 책임집니다.
 */
import { checkTitleAndKind } from './rules';
import { slotToDate } from './time';
import { ReservationError, type Reservation, type ReservationDraft } from './types';

export type ReservationStatus = 'upcoming' | 'active' | 'ended' | 'cancelled';

export interface EditContext {
  now: Date;
  /** 전체 검사 규칙(Chain of Responsibility)을 돌림. 걸리면 예외 */
  validate: (draft: ReservationDraft) => void;
}

export interface ReservationState {
  readonly status: ReservationStatus;
  readonly label: string;
  readonly canEdit: boolean;
  readonly canCancel: boolean;
  readonly canEndEarly: boolean;
  /** 고친 결과를 돌려줌. 허용되지 않으면 ReservationError */
  edit(reservation: Reservation, draft: ReservationDraft, context: EditContext): Reservation;
  cancel(reservation: Reservation, now: Date): Reservation;
  endEarly(reservation: Reservation, now: Date): Reservation;
}

const stamp = (now: Date) => now.toISOString();

class UpcomingState implements ReservationState {
  readonly status = 'upcoming';
  readonly label = '예정';
  readonly canEdit = true;
  readonly canCancel = true;
  readonly canEndEarly = false;

  edit(reservation: Reservation, draft: ReservationDraft, { now, validate }: EditContext): Reservation {
    validate(draft);
    return { ...reservation, ...draft, title: draft.title.trim(), updatedAt: stamp(now) };
  }

  cancel(reservation: Reservation, now: Date): Reservation {
    return { ...reservation, cancelledAt: stamp(now), updatedAt: stamp(now) };
  }

  endEarly(): Reservation {
    throw new ReservationError('not-active');
  }
}

class ActiveState implements ReservationState {
  readonly status = 'active';
  readonly label = '진행 중';
  readonly canEdit = true;
  readonly canCancel = false;
  readonly canEndEarly = true;

  /** 이미 시작했으므로 제목·종류와 끝 시각 앞당기기만 허용 */
  edit(reservation: Reservation, draft: ReservationDraft, { now }: EditContext): Reservation {
    const moved = draft.roomId !== reservation.roomId || draft.date !== reservation.date || draft.start !== reservation.start;
    if (moved || draft.end > reservation.end) throw new ReservationError('active-limited');
    if (slotToDate(draft.date, draft.end) <= now) throw new ReservationError('active-limited');
    const violation = checkTitleAndKind(draft);
    if (violation) throw new ReservationError(violation.code);
    return { ...reservation, title: draft.title.trim(), kind: draft.kind, end: draft.end, updatedAt: stamp(now) };
  }

  cancel(): Reservation {
    throw new ReservationError('already-started');
  }

  /** 지금 진행 중인 30분 칸이 끝나는 시각으로 끝을 당김 */
  endEarly(reservation: Reservation, now: Date): Reservation {
    let end = reservation.start + 1;
    while (slotToDate(reservation.date, end) <= now) end += 1;
    return { ...reservation, end: Math.min(end, reservation.end), updatedAt: stamp(now) };
  }
}

/** 끝났거나 취소된 등록은 기록으로만 남고 아무것도 바꿀 수 없음 */
class ClosedState implements ReservationState {
  readonly canEdit = false;
  readonly canCancel = false;
  readonly canEndEarly = false;
  readonly status: ReservationStatus;
  readonly label: string;

  constructor(status: 'ended' | 'cancelled', label: string) {
    this.status = status;
    this.label = label;
  }

  edit(): Reservation {
    throw new ReservationError('not-editable');
  }
  cancel(): Reservation {
    throw new ReservationError('not-editable');
  }
  endEarly(): Reservation {
    throw new ReservationError('not-editable');
  }
}

const UPCOMING = new UpcomingState();
const ACTIVE = new ActiveState();
const ENDED = new ClosedState('ended', '종료');
const CANCELLED = new ClosedState('cancelled', '취소됨');

/** 지금 시각 기준 상태 객체 */
export function stateOf(reservation: Reservation, now: Date): ReservationState {
  if (reservation.cancelledAt) return CANCELLED;
  if (now < slotToDate(reservation.date, reservation.start)) return UPCOMING;
  if (now < slotToDate(reservation.date, reservation.end)) return ACTIVE;
  return ENDED;
}
