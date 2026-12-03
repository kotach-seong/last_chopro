import { describe, expect, it } from 'vitest';
import { findMapBuilding } from './buildingLinks';
import type { Building } from '../search/searchBuildings';

const make = (name: string): Building => ({ id: name, name, center: [0, 0], polygons: [] });
const mapBuildings = ['공과대학 7호관', '상과대학 2호관', '사범대학 본관', '자연과학대학'].map(make);

describe('findMapBuilding', () => {
  it('띄어쓰기만 다르면 그대로 연결한다', () => {
    expect(findMapBuilding('공과대학7호관', mapBuildings)?.name).toBe('공과대학 7호관');
  });

  it('이름이 다르면 별칭 표로 연결한다', () => {
    expect(findMapBuilding('경상대학2호관', mapBuildings)?.name).toBe('상과대학 2호관');
    expect(findMapBuilding('사범대본관', mapBuildings)?.name).toBe('사범대학 본관');
    expect(findMapBuilding('자연과학대학4호관', mapBuildings)?.name).toBe('자연과학대학');
  });

  it('모르는 건물은 null', () => {
    expect(findMapBuilding('강의실(사회대)', mapBuildings)).toBeNull();
  });
});
