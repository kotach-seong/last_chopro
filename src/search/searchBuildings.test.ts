import { describe, expect, it } from 'vitest';
import { expandAliases, searchBuildings, type Building } from './searchBuildings';

const make = (name: string): Building => ({ id: name, name, center: [0, 0], polygons: [] });
const buildings = ['공과대학 7호관', '공과대학 1호관', '중앙도서관', '의학도서관', '인문대학 1호관', '진수당'].map(make);
const names = (query: string) => searchBuildings(buildings, query).map((b) => b.name);

describe('searchBuildings', () => {
  it('빈 검색어는 결과가 없다', () => {
    expect(names('')).toEqual([]);
    expect(names('   ')).toEqual([]);
  });

  it('띄어쓰기를 무시한다', () => {
    expect(names('공과대학7호관')).toEqual(['공과대학 7호관']);
  });

  it('이름이 검색어로 시작하는 건물을 먼저 보여 준다', () => {
    expect(names('도서관')).toEqual(['의학도서관', '중앙도서관']);
    expect(names('중앙')).toEqual(['중앙도서관']);
  });

  it('줄임말로도 찾는다', () => {
    expect(names('공대 7')).toEqual(['공과대학 7호관']);
    expect(names('인문대')).toEqual(['인문대학 1호관']);
    expect(names('중도')).toEqual(['중앙도서관']);
  });

  it('결과 개수를 제한한다', () => {
    expect(searchBuildings(buildings, '관', 2)).toHaveLength(2);
  });
});

describe('expandAliases', () => {
  it('앞부분 줄임말만 바꾼다', () => {
    expect(expandAliases('공대7호관')).toBe('공과대학7호관');
    expect(expandAliases('진수당')).toBe('진수당');
  });
});
