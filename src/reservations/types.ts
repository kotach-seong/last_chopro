/**
 * 비정기 사용 등록 (동아리방 사용, 특강 등 시간표에 없는 강의실 사용)
 *
 * 시간은 시간표와 같은 30분 칸(slot)으로 다룹니다. slot 0 = 08:00, slot 32 = 24:00
 */

export const RESERVATION_KINDS = {
  club: '동아리 활동',
  lecture: '특강·세미나',
  study: '스터디',
  etc: '기타',
} as const;

export type ReservationKind = keyof typeof RESERVATION_KINDS;

/** 등록·수정할 때 사용자가 입력하는 값 */
export interface ReservationDraft {
  roomId: string;
  kind: ReservationKind;
  title: string;
  /** 'YYYY-MM-DD' (이 PC 시간대 기준) */
  date: string;
  /** 시작 칸 (포함) */
  start: number;
  /** 끝 칸 (포함 안 함) */
  end: number;
}

/** 저장되는 사용 등록. 취소해도 지우지 않고 cancelledAt만 채움 (soft delete) */
export interface Reservation extends ReservationDraft {
  id: string;
  ownerId: string;
  ownerNickname: string;
  createdAt: string;
  updatedAt: string;
  /** 취소한 시각. 있으면 '취소됨' 상태 */
  cancelledAt?: string;
}

export type ReservationErrorCode =
  | 'permission-denied'
  | 'not-found'
  | 'invalid-kind'
  | 'invalid-title'
  | 'invalid-time'
  | 'too-long'
  | 'past'
  | 'too-far'
  | 'class-conflict'
  | 'reservation-conflict'
  | 'limit-exceeded'
  | 'not-editable'
  | 'active-limited'
  | 'already-started'
  | 'not-active'
  | 'save-failed';

export class ReservationError extends Error {
  readonly code: ReservationErrorCode;
  /** 겹친 수업 이름처럼 안내 문구에 넣을 값 */
  readonly detail?: string;

  constructor(code: ReservationErrorCode, detail?: string) {
    super(detail ? `${code}: ${detail}` : code);
    this.name = 'ReservationError';
    this.code = code;
    this.detail = detail;
  }
}
