/**
 * 사용 등록 서비스: 화면은 이 클래스만 부릅니다.
 * - 누가 하는지(로그인·본인 확인) → 검사 규칙(Chain) → 상태별 허용 여부(State) → 저장(Repository)
 */
import type { AuthService } from '../auth/types';
import { randomId } from '../randomId';
import type { TimetableRoom } from '../timetable/types';
import type { ReservationRepository } from './ReservationRepository';
import { assertValid, buildReservationRules, MAX_DAYS_AHEAD, MAX_SLOTS, MAX_UPCOMING_PER_USER, TITLE_MAX, TITLE_MIN } from './rules';
import { stateOf } from './states';
import { ReservationError, type Reservation, type ReservationDraft, type ReservationErrorCode } from './types';

export interface ReservationServiceOptions {
  repository: ReservationRepository;
  auth: AuthService;
  findRoom: (roomId: string) => TimetableRoom | undefined;
  /** 테스트에서 시각을 고정하려고 바꿔 끼움 */
  clock?: () => Date;
  createId?: () => string;
}

const MESSAGES: Record<ReservationErrorCode, (detail?: string) => string> = {
  'permission-denied': () => '본인이 등록한 사용 등록만 바꿀 수 있습니다. 로그인 상태를 확인해 주세요.',
  'not-found': () => '시간표에 없는 강의실이거나 없는 사용 등록입니다.',
  'invalid-kind': () => '사용 종류를 골라 주세요.',
  'invalid-title': () => `제목을 ${TITLE_MIN}~${TITLE_MAX}자로 입력해 주세요.`,
  'invalid-time': () => '시작과 끝 시각을 다시 골라 주세요. (08:00~24:00, 30분 단위)',
  'too-long': () => `한 번에 최대 ${MAX_SLOTS / 2}시간까지 등록할 수 있습니다.`,
  past: () => '이미 지난 시간은 등록할 수 없습니다.',
  'too-far': () => `오늘부터 ${MAX_DAYS_AHEAD}일 뒤까지만 등록할 수 있습니다.`,
  'class-conflict': (d) => `이 시간에는 정규 수업이 있습니다${d ? ` (${d})` : ''}.`,
  'reservation-conflict': (d) => `다른 사람이 먼저 등록한 시간과 겹칩니다${d ? ` (${d})` : ''}.`,
  'limit-exceeded': () => `예정된 사용 등록은 한 사람당 ${MAX_UPCOMING_PER_USER}건까지입니다.`,
  'not-editable': () => '끝났거나 취소된 사용 등록은 바꿀 수 없습니다.',
  'active-limited': () => '이미 시작한 사용 등록은 제목과 종류, 끝 시각 앞당기기만 할 수 있습니다.',
  'already-started': () => '이미 시작해서 취소할 수 없습니다. "일찍 끝내기"를 눌러 주세요.',
  'not-active': () => '진행 중인 사용 등록만 일찍 끝낼 수 있습니다.',
  'save-failed': () => '저장하지 못했습니다. 다시 시도해 주세요.',
};

export function reservationErrorMessage(error: unknown): string {
  if (error instanceof ReservationError) return MESSAGES[error.code](error.detail);
  return MESSAGES['save-failed']();
}

export class ReservationService {
  private readonly repository: ReservationRepository;
  private readonly auth: AuthService;
  private readonly findRoom: (roomId: string) => TimetableRoom | undefined;
  private readonly clock: () => Date;
  private readonly createId: () => string;
  private readonly rules = buildReservationRules();

  constructor({ repository, auth, findRoom, clock = () => new Date(), createId = randomId }: ReservationServiceOptions) {
    this.repository = repository;
    this.auth = auth;
    this.findRoom = findRoom;
    this.clock = clock;
    this.createId = createId;
  }

  /** 모든 사용 등록 (화면 표시용, 누구나 볼 수 있음) */
  all = (): readonly Reservation[] => this.repository.listAll();

  subscribe = (listener: () => void): (() => void) => this.repository.subscribe(listener);

  async create(draft: ReservationDraft): Promise<Reservation> {
    const user = this.requireUser();
    const now = this.clock();
    this.validate(draft, user.uid, now);
    const reservation: Reservation = {
      ...draft,
      title: draft.title.trim(),
      id: this.createId(),
      ownerId: user.uid,
      ownerNickname: user.nickname,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };
    await this.save(() => this.repository.create(reservation));
    return reservation;
  }

  async update(id: string, draft: ReservationDraft): Promise<Reservation> {
    const { reservation, uid, now } = this.findOwn(id);
    const updated = stateOf(reservation, now).edit(reservation, draft, {
      now,
      validate: (d) => this.validate(d, uid, now, id),
    });
    await this.save(() => this.repository.update(updated));
    return updated;
  }

  /** 지우지 않고 '취소됨'으로 보관 */
  async cancel(id: string): Promise<Reservation> {
    const { reservation, now } = this.findOwn(id);
    const cancelled = stateOf(reservation, now).cancel(reservation, now);
    await this.save(() => this.repository.update(cancelled));
    return cancelled;
  }

  async endEarly(id: string): Promise<Reservation> {
    const { reservation, now } = this.findOwn(id);
    const ended = stateOf(reservation, now).endEarly(reservation, now);
    await this.save(() => this.repository.update(ended));
    return ended;
  }

  private requireUser() {
    const state = this.auth.getState();
    if (state.status !== 'signedIn') throw new ReservationError('permission-denied');
    return state.user;
  }

  private findOwn(id: string) {
    const user = this.requireUser();
    const reservation = this.repository.listAll().find((r) => r.id === id);
    if (!reservation) throw new ReservationError('not-found');
    if (reservation.ownerId !== user.uid) throw new ReservationError('permission-denied');
    return { reservation, uid: user.uid, now: this.clock() };
  }

  private validate(draft: ReservationDraft, ownerId: string, now: Date, editingId?: string): void {
    assertValid(this.rules, {
      draft,
      ownerId,
      editingId,
      now,
      room: this.findRoom(draft.roomId),
      existing: this.repository.listAll(),
    });
  }

  private async save(write: () => Promise<void>): Promise<void> {
    try {
      await write();
    } catch {
      throw new ReservationError('save-failed');
    }
  }
}
