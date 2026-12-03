/**
 * 수강편람 시간표 PDF → src/data/timetable.json
 *
 * 실행: npm run timetable -- 2026-2
 *   data-raw/<학기>/major.pdf, liberal.pdf 를 읽습니다. (PDF는 저장소에 올리지 않음)
 *   결과: src/data/timetable.json, 검수용 보고서: data-raw/<학기>/report.json
 */
import fs from 'node:fs';
import path from 'node:path';
import { readPdfPages } from './pdfText.ts';
import { LiberalLayout, MajorLayout, type RawCourse, type TimetableLayout } from './layouts.ts';
import { parseRooms } from './parseRoom.ts';
import { parseSchedule, toRanges } from '../../src/timetable/slots.ts';

const semester = process.argv[2] ?? '2026-2';
const rawDir = path.join('data-raw', semester);
const outFile = path.join('src', 'data', 'timetable.json');

const inputs: { file: string; layout: TimetableLayout }[] = [
  { file: 'major.pdf', layout: new MajorLayout() },
  { file: 'liberal.pdf', layout: new LiberalLayout() },
];

interface ClassEntry {
  name: string;
  professor: string;
  section: string;
  group: string;
  /** [요일, 시작 칸, 끝 칸(미포함)] */
  times: [number, number, number][];
}

interface RoomEntry {
  id: string;
  campus: string;
  building: string;
  room: string;
  classes: ClassEntry[];
}

const problems = {
  noRoom: [] as RawCourse[],
  roomWithoutNumber: [] as RawCourse[],
  noSchedule: [] as RawCourse[],
  unknownScheduleTokens: [] as { course: RawCourse; tokens: string[] }[],
  multiRoom: [] as RawCourse[],
};

const rooms = new Map<string, RoomEntry>();
const seen = new Set<string>();
let total = 0;

for (const { file, layout } of inputs) {
  const pdf = path.join(rawDir, file);
  if (!fs.existsSync(pdf)) {
    console.warn(`건너뜀: ${pdf} 없음`);
    continue;
  }
  const courses = layout.parse(await readPdfPages(pdf));
  console.log(`${layout.source}: 수업 ${courses.length}개`);
  total += courses.length;

  for (const course of courses) {
    // 시간이 정해지지 않은 수업(캡스톤·현장실습 등)은 '0'으로 표시됨
    const scheduleText = course.scheduleText.trim() === '0' ? '' : course.scheduleText;
    const { slots, unknown } = parseSchedule(scheduleText);
    if (unknown.length) problems.unknownScheduleTokens.push({ course, tokens: unknown });
    if (!slots.length) {
      problems.noSchedule.push(course);
      continue;
    }
    // 강의실이 비었거나 ':'만 있는 수업(현장실습·인턴십·원격 등)
    const refs = parseRooms(course.roomText);
    if (!refs.length) {
      problems.noRoom.push(course);
      continue;
    }
    // 강의실이 여러 개인데 어느 시간이 어느 강의실인지는 PDF에 없음 → 모든 시간에 모든 강의실을 사용 중으로 봄
    if (refs.length > 1) problems.multiRoom.push(course);
    const times = toRanges(slots).map((r) => [r.day, r.start, r.end] as [number, number, number]);

    for (const ref of refs) {
      if (!ref.room) {
        problems.roomWithoutNumber.push(course);
        continue;
      }
      const id = `${ref.building} ${ref.room}`;
      const key = [id, course.name, course.section, course.professor, JSON.stringify(times)].join('|');
      if (seen.has(key)) continue; // 여러 학과에 같은 수업이 실린 경우
      seen.add(key);

      let entry = rooms.get(id);
      if (!entry) {
        entry = { id, campus: ref.campus, building: ref.building, room: ref.room, classes: [] };
        rooms.set(id, entry);
      }
      entry.classes.push({ name: course.name, professor: course.professor, section: course.section, group: course.group, times });
    }
  }
}

const sortedRooms = [...rooms.values()].sort((a, b) => a.id.localeCompare(b.id, 'ko', { numeric: true }));
const output = {
  semester,
  source: '전북대학교 수강편람 수업시간표(전공·교양) PDF에서 변환. 학기 중 변경·휴강·보강·시험은 반영되지 않음',
  slotRule: '교시 nA = (8+n):00, nB = (8+n):30. times = [요일(0=월), 시작 칸, 끝 칸(미포함)], 칸 0 = 08:00, 칸 하나 = 30분',
  rooms: sortedRooms,
};
fs.writeFileSync(outFile, JSON.stringify(output));

const brief = (c: RawCourse) => ({ source: c.source, page: c.page, group: c.group, name: c.name, section: c.section, room: c.roomText, schedule: c.scheduleText });
fs.writeFileSync(
  path.join(rawDir, 'report.json'),
  JSON.stringify(
    {
      noRoom: problems.noRoom.map(brief),
      roomWithoutNumber: problems.roomWithoutNumber.map(brief),
      noSchedule: problems.noSchedule.map(brief),
      unknownScheduleTokens: problems.unknownScheduleTokens.map((p) => ({ ...brief(p.course), tokens: p.tokens })),
      multiRoom: problems.multiRoom.map(brief),
    },
    null,
    1,
  ),
);

const campuses = new Map<string, number>();
for (const r of sortedRooms) campuses.set(r.campus, (campuses.get(r.campus) ?? 0) + 1);
console.log(`읽은 수업 ${total}개 → 강의실 ${sortedRooms.length}개, 수업 배정 ${sortedRooms.reduce((n, r) => n + r.classes.length, 0)}건`);
console.log('캠퍼스별 강의실:', Object.fromEntries(campuses));
console.log('검수 필요:', Object.fromEntries(Object.entries(problems).map(([k, v]) => [k, v.length])));
console.log(`저장: ${outFile} (${(fs.statSync(outFile).size / 1024).toFixed(0)}KB)`);
