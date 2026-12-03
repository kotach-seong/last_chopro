/**
 * 전북대 교시 규칙
 * - 한 교시 = 1시간, A = 앞 30분, B = 뒤 30분
 * - nA = (8+n):00, nB = (8+n):30  → 0A = 08:00, 1A = 09:00, 15B = 23:30~24:00
 *
 * 하루를 30분 칸(slot)으로 나눠 다룹니다. slot 0 = 08:00~08:30, slot 2 = 09:00(1A)
 */

export const DAYS = ['월', '화', '수', '목', '금', '토', '일'] as const;
export type DayName = (typeof DAYS)[number];
/** 0 = 월요일 … 6 = 일요일 */
export type DayIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6;

const FIRST_SLOT_MINUTES = 8 * 60;
const SLOT_MINUTES = 30;
export const SLOTS_PER_DAY = 32; // 08:00 ~ 24:00

export interface Slot {
  day: DayIndex;
  slot: number;
}

/** 같은 요일에 이어지는 칸을 묶은 구간. end는 포함하지 않음 */
export interface SlotRange {
  day: DayIndex;
  start: number;
  end: number;
}

const PERIOD_PATTERN = /^([월화수목금토일])(\d{1,2})-([AB])$/;

/** "월1-A" 같은 한 칸을 해석합니다. 형식이 다르면 null */
export function parsePeriod(token: string): Slot | null {
  const match = PERIOD_PATTERN.exec(token.trim());
  if (!match) return null;
  const period = Number(match[2]);
  if (period > 15) return null;
  return {
    day: DAYS.indexOf(match[1] as DayName) as DayIndex,
    slot: period * 2 + (match[3] === 'B' ? 1 : 0),
  };
}

/** "월1-A,월1-B,수3-A" 처럼 쉼표로 이어진 시간 문자열을 해석합니다. */
export function parseSchedule(text: string): { slots: Slot[]; unknown: string[] } {
  const slots: Slot[] = [];
  const unknown: string[] = [];
  // PDF에서 읽으면 '수 4-A'처럼 공백이 끼어 있을 수 있음
  for (const token of text.split(',').map((t) => t.replace(/\s+/g, '')).filter(Boolean)) {
    const slot = parsePeriod(token);
    if (slot) slots.push(slot);
    else unknown.push(token);
  }
  return { slots, unknown };
}

/** 칸 목록을 요일별 연속 구간으로 묶습니다. (중복 칸은 하나로) */
export function toRanges(slots: readonly Slot[]): SlotRange[] {
  const keys = [...new Set(slots.map((s) => s.day * 100 + s.slot))].sort((a, b) => a - b);
  const ranges: SlotRange[] = [];
  for (const key of keys) {
    const day = Math.floor(key / 100) as DayIndex;
    const slot = key % 100;
    const last = ranges[ranges.length - 1];
    if (last && last.day === day && last.end === slot) last.end = slot + 1;
    else ranges.push({ day, start: slot, end: slot + 1 });
  }
  return ranges;
}

/** 칸이 시작하는 시각(자정부터 분) */
export function slotStartMinutes(slot: number): number {
  return FIRST_SLOT_MINUTES + slot * SLOT_MINUTES;
}

/** 분 → "09:00" */
export function formatMinutes(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** 구간 → "월 09:00~10:30" */
export function formatRange(range: SlotRange): string {
  return `${DAYS[range.day]} ${formatMinutes(slotStartMinutes(range.start))}~${formatMinutes(slotStartMinutes(range.end))}`;
}
