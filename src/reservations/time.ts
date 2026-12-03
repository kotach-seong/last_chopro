/** 사용 등록에서 쓰는 날짜·칸 계산 (이 PC 시간대 기준) */
import { DAYS, formatMinutes, slotStartMinutes, SLOTS_PER_DAY } from '../timetable/slots';

export { SLOTS_PER_DAY };

/** Date → 'YYYY-MM-DD' */
export function toDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/** 'YYYY-MM-DD' 형식이고 실제로 있는 날짜인지 */
export function isDateKey(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return toDateKey(date) === value;
}

/** 'YYYY-MM-DD'의 slot 칸이 시작하는 순간 */
export function slotToDate(dateKey: string, slot: number): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, m - 1, d, 0, slotStartMinutes(slot));
}

/** 날짜의 요일 (0=월 … 6=일, 시간표와 같은 방식) */
export function weekdayOf(dateKey: string): number {
  return (slotToDate(dateKey, 0).getDay() + 6) % 7;
}

/** 오늘부터 며칠 뒤인지 (오늘 = 0, 어제 = -1) */
export function daysFromToday(dateKey: string, now: Date): number {
  const target = slotToDate(dateKey, 0);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 8);
  return Math.round((target.getTime() - today.getTime()) / 86_400_000);
}

/** 오늘부터 days일 뒤까지의 날짜 목록 */
export function upcomingDateKeys(now: Date, days: number): string[] {
  return Array.from({ length: days + 1 }, (_, i) => toDateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() + i)));
}

/** 'YYYY-MM-DD' → "12/3(목)" */
export function formatDateKey(dateKey: string): string {
  const [, m, d] = dateKey.split('-').map(Number);
  return `${m}/${d}(${DAYS[weekdayOf(dateKey)]})`;
}

/** 칸 → "09:00" (32 → "24:00") */
export function slotLabel(slot: number): string {
  return formatMinutes(slotStartMinutes(slot));
}
