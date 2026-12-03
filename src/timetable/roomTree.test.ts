import { describe, expect, it } from 'vitest';
import { buildRoomTree, floorOf, RoomGroup, RoomLeaf, type TreeSource } from './roomTree';

interface Row {
  building: string;
  room: string;
  empty: boolean;
}

const source: TreeSource<Row> = {
  building: (r) => r.building,
  room: (r) => r.room,
  key: (r) => `${r.building} ${r.room}`,
  label: (r) => `${r.room}호`,
  empty: (r) => r.empty,
};

const labels = (group: RoomGroup<Row>): unknown[] =>
  group.children.map((c) => (c instanceof RoomGroup ? { [c.label]: labels(c) } : c.label));

describe('층 나누기', () => {
  it('세 자리·네 자리 호실은 앞자리가 층', () => {
    expect(floorOf('204')).toEqual({ order: 2, label: '2층' });
    expect(floorOf('130-1')).toEqual({ order: 1, label: '1층' });
    expect(floorOf('4051')).toEqual({ order: 4, label: '4층' });
  });

  it('B로 시작하거나 앞자리가 0이면 지하, 모르는 모양은 기타', () => {
    expect(floorOf('B11').label).toBe('지하');
    expect(floorOf('B111').label).toBe('지하');
    expect(floorOf('002').label).toBe('지하');
    expect(floorOf('T03')).toEqual({ order: 99, label: '기타' });
  });
});

describe('강의실 묶음 (Composite)', () => {
  const rows: Row[] = [
    { building: '공대7호관', room: '330', empty: false },
    { building: '공대7호관', room: '102', empty: true },
    { building: '공대7호관', room: '204', empty: true },
    { building: '공대7호관', room: '110', empty: false },
    { building: '공대7호관', room: 'B11', empty: true },
  ];

  it('층별로 묶고, 낮은 층부터·호실 번호순으로 놓는다', () => {
    expect(labels(buildRoomTree('공대7호관', rows, source))).toEqual([
      { 지하: ['B11호'] },
      { '1층': ['102호', '110호'] },
      { '2층': ['204호'] },
      { '3층': ['330호'] },
    ]);
  });

  it('강의실·층·건물 어느 단계에서든 같은 방법으로 비어 있는 수를 센다', () => {
    const tree = buildRoomTree('공대7호관', rows, source);
    expect(tree.summary()).toEqual({ total: 5, empty: 3 });
    const firstFloor = tree.children[1] as RoomGroup<Row>;
    expect(firstFloor.summary()).toEqual({ total: 2, empty: 1 });
    expect((firstFloor.children[0] as RoomLeaf<Row>).summary()).toEqual({ total: 1, empty: 1 });
  });

  it('시간표 건물이 여러 개 묶이면 건물 → 층 → 강의실로 한 단계 더 생긴다', () => {
    const tree = buildRoomTree('자연과학대학', [
      { building: '자연과학대학2호관', room: '201', empty: true },
      { building: '자연과학대학1호관', room: '101', empty: false },
      { building: '자연과학대학1호관', room: '301', empty: true },
    ], source);
    expect(labels(tree)).toEqual([
      { 자연과학대학1호관: [{ '1층': ['101호'] }, { '3층': ['301호'] }] },
      { 자연과학대학2호관: [{ '2층': ['201호'] }] },
    ]);
    expect(tree.summary()).toEqual({ total: 3, empty: 2 });
    expect(tree.leaves().map((l) => l.key)).toEqual(['자연과학대학1호관 101', '자연과학대학1호관 301', '자연과학대학2호관 201']);
  });

  it('강의실이 없으면 빈 묶음', () => {
    expect(buildRoomTree('빈 건물', [], source).summary()).toEqual({ total: 0, empty: 0 });
  });
});
