/**
 * [Chain of Responsibility] 사용 등록 검사 규칙
 *
 * 규칙 하나가 클래스 하나입니다. 각 규칙은 자기 검사만 하고, 통과하면 다음 규칙에 넘깁니다.
 * 처음 걸린 규칙의 이유 하나만 사용자에게 보여 줍니다.
 * 규칙을 더하거나 순서를 바꿀 때 다른 규칙을 고치지 않아도 됩니다 (buildReservationRules만 고침).
 */
import type { TimetableRoom } from '../timetable/types';
import { daysFromToday, isDateKey, slotLabel, slotToDate, SLOTS_PER_DAY, weekdayOf } from './time';
import { RESERVATION_KINDS, ReservationError, type Reservation, type ReservationDraft, type ReservationErrorCode } from './types';

export const MAX_SLOTS = 8; // 4시간
export const MAX_DAYS_AHEAD = 14;
export const MAX_UPCOMING_PER_USER = 5;
export const TITLE_MIN = 2;
export const TITLE_MAX = 30;

export interface RuleContext {
  draft: ReservationDraft;
  ownerId: string;
  /** 수정 중이면 그 등록의 id (자기 자신과 겹친다고 하지 않도록) */
  editingId?: string;
  now: Date;
  /** 시간표의 강의실. 없으면 시간표에 없는 강의실 */
  room: TimetableRoom | undefined;
  /** 지금까지 저장된 모든 사용 등록 (취소된 것 포함) */
  existing: readonly Reservation[];
}

export interface RuleViolation {
  code: ReservationErrorCode;
  detail?: string;
}

export abstract class ReservationRule {
  private next?: ReservationRule;

  /** 다음 규칙을 이어 붙이고, 이어 붙인 규칙을 돌려줌 (a.then(b).then(c)) */
  then(next: ReservationRule): ReservationRule {
    this.next = next;
    return next;
  }

  /** 걸린 규칙의 이유, 모두 통과하면 null */
  check(context: RuleContext): RuleViolation | null {
    return this.inspect(context) ?? this.next?.check(context) ?? null;
  }

  protected abstract inspect(context: RuleContext): RuleViolation | null;
}

/** 1. 시간표에 있는 강의실, 올바른 종류, 제목 2~30자 */
export class BasicFieldsRule extends ReservationRule {
  protected inspect({ draft, room }: RuleContext): RuleViolation | null {
    if (!room) return { code: 'not-found' };
    return checkTitleAndKind(draft);
  }
}

/** 2. 날짜 형식, 30분 칸, 08:00~24:00 안, 최대 4시간 */
export class TimeRangeRule extends ReservationRule {
  protected inspect({ draft }: RuleContext): RuleViolation | null {
    const { date, start, end } = draft;
    if (!isDateKey(date) || !Number.isInteger(start) || !Number.isInteger(end)) return { code: 'invalid-time' };
    if (start < 0 || end > SLOTS_PER_DAY || start >= end) return { code: 'invalid-time' };
    if (end - start > MAX_SLOTS) return { code: 'too-long' };
    return null;
  }
}

/** 3. 이미 지난 시간은 안 되고, 2주 뒤까지만 */
export class BookingWindowRule extends ReservationRule {
  protected inspect({ draft, now }: RuleContext): RuleViolation | null {
    // 지금 진행 중인 30분 칸부터는 등록 가능 (예: 15:12에 15:00 시작으로 '지금부터' 등록)
    if (slotToDate(draft.date, draft.start + 1) <= now) return { code: 'past' };
    if (daysFromToday(draft.date, now) > MAX_DAYS_AHEAD) return { code: 'too-far' };
    return null;
  }
}

/** 4. 정규 수업과 겹치면 거절 */
export class ClassConflictRule extends ReservationRule {
  protected inspect({ draft, room }: RuleContext): RuleViolation | null {
    const day = weekdayOf(draft.date);
    for (const c of room?.classes ?? []) {
      const hit = c.times.find(([d, s, e]) => d === day && s < draft.end && draft.start < e);
      if (hit) return { code: 'class-conflict', detail: `${c.name} ${slotLabel(hit[1])}~${slotLabel(hit[2])}` };
    }
    return null;
  }
}

/** 5. 다른 사용 등록과 겹치면 거절 (먼저 등록한 사람 우선) */
export class ReservationConflictRule extends ReservationRule {
  protected inspect({ draft, editingId, existing }: RuleContext): RuleViolation | null {
    const hit = existing.find(
      (r) =>
        r.id !== editingId &&
        !r.cancelledAt &&
        r.roomId === draft.roomId &&
        r.date === draft.date &&
        r.start < draft.end &&
        draft.start < r.end,
    );
    return hit ? { code: 'reservation-conflict', detail: `${hit.title} ${slotLabel(hit.start)}~${slotLabel(hit.end)}` } : null;
  }
}

/** 6. 한 사람이 가진 예정·진행 중 등록은 5건까지 */
export class UserLimitRule extends ReservationRule {
  protected inspect({ ownerId, editingId, existing, now }: RuleContext): RuleViolation | null {
    const active = existing.filter((r) => r.ownerId === ownerId && r.id !== editingId && !r.cancelledAt && slotToDate(r.date, r.end) > now);
    return active.length >= MAX_UPCOMING_PER_USER ? { code: 'limit-exceeded' } : null;
  }
}

/** 제목·종류 검사 (진행 중인 등록을 고칠 때도 씀) */
export function checkTitleAndKind(draft: Pick<ReservationDraft, 'title' | 'kind'>): RuleViolation | null {
  if (!Object.hasOwn(RESERVATION_KINDS, draft.kind)) return { code: 'invalid-kind' };
  const title = draft.title.trim();
  if (title.length < TITLE_MIN || title.length > TITLE_MAX) return { code: 'invalid-title' };
  return null;
}

/** 검사 순서: 입력 형식 → 시간 → 등록 가능 기간 → 수업 겹침 → 다른 등록 겹침 → 개수 */
export function buildReservationRules(): ReservationRule {
  const first = new BasicFieldsRule();
  first
    .then(new TimeRangeRule())
    .then(new BookingWindowRule())
    .then(new ClassConflictRule())
    .then(new ReservationConflictRule())
    .then(new UserLimitRule());
  return first;
}

/** 규칙에 걸리면 ReservationError를 던짐 */
export function assertValid(rules: ReservationRule, context: RuleContext): void {
  const violation = rules.check(context);
  if (violation) throw new ReservationError(violation.code, violation.detail);
}
