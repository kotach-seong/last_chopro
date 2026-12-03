/**
 * [Composite] 건물 → (시간표 건물) → 층 → 강의실 묶음
 *
 * 강의실 하나(RoomLeaf)와 묶음(RoomGroup)이 같은 약속(RoomNode)을 지켜서,
 * "몇 개 중 몇 개 비어 있음"을 어느 단계에서든 같은 방법(summary)으로 구합니다.
 * 지도 건물 하나에 시간표 건물이 여러 개 묶인 경우(예: 자연과학대학 1·2호관)는 단계가 하나 더 생기는데,
 * 화면은 깊이를 신경 쓰지 않고 자식을 그대로 그리면 됩니다.
 */

export interface StatusSummary {
  total: number;
  empty: number;
}

export interface RoomNode {
  readonly kind: 'group' | 'room';
  readonly key: string;
  readonly label: string;
  summary(): StatusSummary;
}

export class RoomLeaf<T> implements RoomNode {
  readonly kind = 'room';
  readonly key: string;
  readonly label: string;
  readonly item: T;
  private readonly empty: boolean;

  constructor(key: string, label: string, item: T, empty: boolean) {
    this.key = key;
    this.label = label;
    this.item = item;
    this.empty = empty;
  }

  summary(): StatusSummary {
    return { total: 1, empty: this.empty ? 1 : 0 };
  }
}

export class RoomGroup<T> implements RoomNode {
  readonly kind = 'group';
  readonly key: string;
  readonly label: string;
  readonly children: (RoomGroup<T> | RoomLeaf<T>)[] = [];

  constructor(key: string, label: string) {
    this.key = key;
    this.label = label;
  }

  add(child: RoomGroup<T> | RoomLeaf<T>): this {
    this.children.push(child);
    return this;
  }

  /** 자식이 강의실이든 묶음이든 같은 방법으로 더함 */
  summary(): StatusSummary {
    return this.children.reduce(
      (sum, child) => {
        const s = child.summary();
        return { total: sum.total + s.total, empty: sum.empty + s.empty };
      },
      { total: 0, empty: 0 },
    );
  }

  /** 이 묶음 아래 모든 강의실 */
  leaves(): RoomLeaf<T>[] {
    return this.children.flatMap((c) => (c instanceof RoomGroup ? c.leaves() : [c]));
  }
}

/**
 * 호실 이름 → 층
 * - '204', '130-1' → 앞자리 (2층, 1층)
 * - '1020' (예술대학 4자리) → 앞자리 (1층)
 * - 'B11', 'B111', 앞자리 0('002') → 지하
 * - 그 밖('T03' 등) → 기타
 */
export function floorOf(roomNo: string): { order: number; label: string } {
  if (/^B/i.test(roomNo)) return { order: -1, label: '지하' };
  const digits = /^(\d{3,4})(?:-\d+)?$/.exec(roomNo.trim())?.[1];
  if (!digits) return { order: 99, label: '기타' };
  const floor = Number(digits[0]);
  return floor === 0 ? { order: -1, label: '지하' } : { order: floor, label: `${floor}층` };
}

export interface TreeSource<T> {
  /** 시간표 건물 이름 (지도 건물 하나에 여럿일 수 있음) */
  building: (item: T) => string;
  room: (item: T) => string;
  key: (item: T) => string;
  label: (item: T) => string;
  empty: (item: T) => boolean;
}

/** 강의실 목록 → 묶음 트리. 층은 낮은 층부터, 호실은 번호순 */
export function buildRoomTree<T>(rootLabel: string, items: readonly T[], source: TreeSource<T>): RoomGroup<T> {
  const root = new RoomGroup<T>('root', rootLabel);
  const buildings = [...new Set(items.map(source.building))].sort((a, b) => a.localeCompare(b, 'ko', { numeric: true }));
  const nested = buildings.length > 1;

  for (const name of buildings) {
    const parent = nested ? new RoomGroup<T>(`b:${name}`, name) : root;
    const inBuilding = items.filter((item) => source.building(item) === name);
    const floors = new Map<number, { label: string; items: T[] }>();
    for (const item of inBuilding) {
      const floor = floorOf(source.room(item));
      const entry = floors.get(floor.order) ?? { label: floor.label, items: [] };
      entry.items.push(item);
      floors.set(floor.order, entry);
    }
    for (const [order, floor] of [...floors].sort(([a], [b]) => a - b)) {
      const group = new RoomGroup<T>(`${parent.key}/f:${order}`, floor.label);
      floor.items
        .sort((a, b) => source.room(a).localeCompare(source.room(b), 'ko', { numeric: true }))
        .forEach((item) => group.add(new RoomLeaf(source.key(item), source.label(item), item, source.empty(item))));
      parent.add(group);
    }
    if (nested) root.add(parent);
  }
  return root;
}
