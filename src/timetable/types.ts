/** src/data/timetable.json 의 모양 */

export interface TimetableClass {
  name: string;
  professor: string;
  section: string;
  group: string;
  /** [요일(0=월), 시작 칸, 끝 칸(미포함)], 칸 0 = 08:00, 칸 하나 = 30분 */
  times: number[][];
}

export interface TimetableRoom {
  /** 예: "공과대학7호관 204" */
  id: string;
  campus: string;
  building: string;
  room: string;
  classes: TimetableClass[];
}
