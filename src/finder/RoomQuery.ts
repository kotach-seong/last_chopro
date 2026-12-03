/**
 * [Builder] 빈 강의실 검색 조건
 *
 * 조건(날짜, 시작 시각 또는 "지금", 필요한 시간, 건물)은 모두 기본값이 있고 골라서 바꿉니다.
 * 화면은 바꾼 조건만 이어 부르고(builder.on(...).from(...)), build()에서 한 번에 검사해
 * 항상 올바른 RoomQuery만 검색 함수로 넘어가게 합니다.
 */
import { daysFromToday, isDateKey, slotLabel, toDateKey } from '../reservations/time';
import { toDaySlot } from '../timetable/roomStatus';
import { SLOTS_PER_DAY } from '../timetable/slots';

export const MAX_SEARCH_DAYS = 14;
export const DURATION_OPTIONS = [1, 2, 3, 4, 6, 8] as const; // 30분 칸 수: 30분 ~ 4시간

export interface RoomQuery {
  readonly date: string;
  readonly start: number;
  /** 최소한 이만큼(칸 수) 이어서 비어 있어야 함 */
  readonly minSlots: number;
  /** 지도 건물 id. null이면 전체 */
  readonly buildingId: string | null;
}

export class RoomQueryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RoomQueryError';
  }
}

export class RoomQueryBuilder {
  private readonly today: Date;
  private date: string;
  private start: number;
  private minSlots = 2;
  private buildingId: string | null = null;

  /** 기본값: 오늘, 지금 진행 중인 30분 칸부터, 1시간 이상, 전체 건물 */
  constructor(now: Date) {
    this.today = now;
    this.date = toDateKey(now);
    this.start = clampSlot(toDaySlot(now).slot);
  }

  on(dateKey: string): this {
    this.date = dateKey;
    return this;
  }

  from(slot: number): this {
    this.start = slot;
    return this;
  }

  /** 오늘 지금부터 */
  fromNow(): this {
    this.date = toDateKey(this.today);
    this.start = clampSlot(toDaySlot(this.today).slot);
    return this;
  }

  atLeast(slots: number): this {
    this.minSlots = slots;
    return this;
  }

  inBuilding(buildingId: string | null): this {
    this.buildingId = buildingId;
    return this;
  }

  build(): RoomQuery {
    if (!isDateKey(this.date)) throw new RoomQueryError('날짜를 다시 골라 주세요.');
    const days = daysFromToday(this.date, this.today);
    if (days < 0 || days > MAX_SEARCH_DAYS) throw new RoomQueryError(`오늘부터 ${MAX_SEARCH_DAYS}일 뒤까지만 찾을 수 있습니다.`);
    if (!Number.isInteger(this.start) || this.start < 0 || this.start >= SLOTS_PER_DAY) throw new RoomQueryError('시작 시각을 다시 골라 주세요.');
    if (!Number.isInteger(this.minSlots) || this.minSlots < 1) throw new RoomQueryError('필요한 시간을 다시 골라 주세요.');
    if (this.start + this.minSlots > SLOTS_PER_DAY) {
      throw new RoomQueryError(`${slotLabel(this.start)}부터는 24:00까지 ${(SLOTS_PER_DAY - this.start) * 30}분밖에 남지 않습니다.`);
    }
    return Object.freeze({ date: this.date, start: this.start, minSlots: this.minSlots, buildingId: this.buildingId });
  }
}

/** 08:00 전이면 08:00, 24:00 가까우면 23:30 칸 */
function clampSlot(slot: number): number {
  return Math.min(Math.max(slot, 0), SLOTS_PER_DAY - 1);
}
