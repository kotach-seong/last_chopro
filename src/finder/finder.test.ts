import { describe, expect, it } from 'vitest';
import type { Reservation } from '../reservations/types';
import type { Building } from '../search/searchBuildings';
import type { TimetableRoom } from '../timetable/types';
import { findFreeRooms, type RoomEntry } from './findFreeRooms';
import { RoomQueryBuilder, RoomQueryError } from './RoomQuery';
import { byRoomName, distanceMeters, longestFreeFirst, nearestFirst, sortRooms } from './sortStrategies';

// 2026-12-03(목) 15:12
const NOW = new Date(2026, 11, 3, 15, 12);

const building = (id: string, name: string, center: [number, number]): Building => ({ id, name, center, polygons: [] });
const A = building('a', '가관', [127.13, 35.846]);
const B = building('b', '나관', [127.14, 35.846]); // 가관에서 동쪽으로 약 900m

const room = (b: Building, no: string, times: number[][] = []): RoomEntry => ({
  building: b,
  room: { id: `${b.name} ${no}`, campus: '전주', building: b.name, room: no, classes: times.length ? [{ name: '수업', professor: '', section: '', group: '', times }] : [] } as TimetableRoom,
});

const ROOMS = [
  room(A, '101', [[3, 16, 18]]), // 목 16:00~17:00 수업 → 15:00부터 1시간만 빔
  room(A, '201', [[3, 12, 16]]), // 목 14:00~16:00 수업 중
  room(B, '101'), // 수업 없음
  room(B, '301', [[3, 20, 22]]), // 목 18:00~19:00 수업
];

describe('검색 조건 (Builder)', () => {
  it('아무것도 고르지 않으면 오늘, 지금 칸부터, 1시간 이상, 전체 건물', () => {
    expect(new RoomQueryBuilder(NOW).build()).toEqual({ date: '2026-12-03', start: 14, minSlots: 2, buildingId: null });
  });

  it('바꾼 조건만 이어서 적용한다', () => {
    const query = new RoomQueryBuilder(NOW).on('2026-12-04').from(4).atLeast(6).inBuilding('a').build();
    expect(query).toEqual({ date: '2026-12-04', start: 4, minSlots: 6, buildingId: 'a' });
    expect(Object.isFrozen(query)).toBe(true);
  });

  it('지금부터로 되돌리면 날짜와 시작이 다시 지금이 된다', () => {
    expect(new RoomQueryBuilder(NOW).on('2026-12-05').from(2).fromNow().build()).toMatchObject({ date: '2026-12-03', start: 14 });
  });

  it('08:00 전에는 08:00 칸부터 찾는다', () => {
    expect(new RoomQueryBuilder(new Date(2026, 11, 3, 6, 0)).build().start).toBe(0);
  });

  it('잘못된 조건은 build에서 이유와 함께 거절한다', () => {
    const fails = (b: RoomQueryBuilder) => () => b.build();
    expect(fails(new RoomQueryBuilder(NOW).on('2026-12-02'))).toThrow(RoomQueryError);
    expect(fails(new RoomQueryBuilder(NOW).on('2026-12-18'))).toThrow('14일 뒤까지');
    expect(fails(new RoomQueryBuilder(NOW).from(32))).toThrow('시작 시각');
    expect(fails(new RoomQueryBuilder(NOW).atLeast(0))).toThrow('필요한 시간');
    expect(fails(new RoomQueryBuilder(NOW).from(30).atLeast(4))).toThrow('23:00부터는 24:00까지 60분');
  });
});

describe('빈 강의실 찾기', () => {
  const ids = (rooms: { room: TimetableRoom }[]) => rooms.map((r) => r.room.id);

  it('시작 칸이 비어 있고 필요한 시간만큼 이어서 비는 강의실만 고른다', () => {
    const oneHour = findFreeRooms(new RoomQueryBuilder(NOW).build(), ROOMS, []);
    expect(ids(oneHour)).toEqual(['가관 101', '나관 101', '나관 301']);
    expect(oneHour[0].free).toEqual({ start: 14, end: 16 });

    const twoHours = findFreeRooms(new RoomQueryBuilder(NOW).atLeast(4).build(), ROOMS, []);
    expect(ids(twoHours)).toEqual(['나관 101', '나관 301']);
  });

  it('건물을 고르면 그 건물만', () => {
    expect(ids(findFreeRooms(new RoomQueryBuilder(NOW).inBuilding('b').build(), ROOMS, []))).toEqual(['나관 101', '나관 301']);
  });

  it('요일이 다르면 그 요일 수업으로 계산한다', () => {
    // 금요일에는 가관 201도 비어 있음
    expect(ids(findFreeRooms(new RoomQueryBuilder(NOW).on('2026-12-04').build(), ROOMS, []))).toContain('가관 201');
  });

  it('그날 학생 사용 등록도 사용 중으로 치고, 취소된 등록은 무시한다', () => {
    const reservation = { roomId: '나관 101', date: '2026-12-03', start: 15, end: 17 } as Reservation;
    const query = new RoomQueryBuilder(NOW).build();
    // 15:30부터 등록이 있어 15:00~15:30 30분만 빔 → 1시간 조건에서 빠짐, 30분 조건에서는 나옴
    expect(ids(findFreeRooms(query, ROOMS, [reservation]))).not.toContain('나관 101');
    const halfHour = findFreeRooms(new RoomQueryBuilder(NOW).atLeast(1).build(), ROOMS, [reservation]);
    expect(halfHour.find((r) => r.room.id === '나관 101')?.free).toEqual({ start: 14, end: 15 });
    expect(ids(findFreeRooms(query, ROOMS, [{ ...reservation, cancelledAt: 'x' }]))).toContain('나관 101');
    expect(ids(findFreeRooms(query, ROOMS, [{ ...reservation, date: '2026-12-04' }]))).toContain('나관 101');
  });
});

describe('정렬 (Strategy)', () => {
  const found = findFreeRooms(new RoomQueryBuilder(NOW).build(), ROOMS, []);
  const names = (rooms: { room: TimetableRoom }[]) => rooms.map((r) => r.room.id);

  it('오래 비는 순: 끝나는 시각이 늦은 강의실 먼저', () => {
    expect(names(sortRooms(found, longestFreeFirst))).toEqual(['나관 101', '나관 301', '가관 101']);
  });

  it('이름순: 건물, 호실 순', () => {
    expect(names(sortRooms(found, byRoomName))).toEqual(['가관 101', '나관 101', '나관 301']);
  });

  it('가까운 순: 기준 위치에서 건물까지 거리 순, 거리도 알려 준다', () => {
    const nearB = nearestFirst([127.141, 35.846]);
    expect(names(sortRooms(found, nearB))).toEqual(['나관 101', '나관 301', '가관 101']);
    expect(nearB.describe?.(found[0])).toBe('990m'); // 가관
    expect(nearB.describe?.(found[1])).toBe('90m'); // 나관
    expect(nearestFirst([127.15, 35.846]).describe?.(found[0])).toBe('1.8km');
  });

  it('거리 계산은 실제 거리와 비슷하다 (경도 0.01도 ≈ 900m)', () => {
    expect(distanceMeters(A.center, B.center)).toBeGreaterThan(880);
    expect(distanceMeters(A.center, B.center)).toBeLessThan(920);
  });

  it('정렬은 원래 목록을 바꾸지 않는다', () => {
    const before = names(found);
    sortRooms(found, longestFreeFirst);
    expect(names(found)).toEqual(before);
  });
});
