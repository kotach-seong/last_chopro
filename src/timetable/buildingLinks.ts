/**
 * 시간표(수강편람)의 건물 이름 ↔ 지도(OpenStreetMap)의 건물 이름 연결
 *
 * 띄어쓰기만 다른 경우는 자동으로 연결되고, 이름이 다른 경우만 아래 표에 적습니다.
 * 확실하지 않은 건물은 넣지 않았습니다. (지도에서 클릭해도 강의실이 안 나옴)
 */
import type { Building } from '../search/searchBuildings';

/** 시간표 이름(띄어쓰기 없음) → 지도 이름 */
export const BUILDING_ALIASES: Record<string, string> = {
  간호대학: '전북대학교 간호대학',
  경상대학1호관: '상과대학 1호관',
  경상대학2호관: '상과대학 2호관',
  경상대학3호관: '상과대학 3호관',
  과학관: '사범대학 과학관',
  글로벌인재관: '약학대학 글로벌인재관',
  사범대본관: '사범대학 본관',
  예체능관: '사범대학 예체능관',
  의학계열공용관: '의학계열공용관',
  '의학계열공용관(치과대학4호관)': '의학계열공용관',
  // 지도에는 자연과학대학 건물들이 호관 구분 없이 같은 이름으로 올라와 있음
  자연과학대학본관: '자연과학대학',
  자연과학대학1호관: '자연과학대학',
  자연과학대학2호관: '자연과학대학',
  자연과학대학4호관: '자연과학대학',
  정보화교육동: '정보전산원 교육동',
  학군단: '전북대학교 106 학생군사교육단',
  박물관: '전북대학교박물관',
  법학전문대학원: '법학전문대학원 본관',
  농업생명과학대학2호관강당: '농업생명과학대학 2호관',
};

const compact = (name: string) => name.replace(/\s+/g, '');

/** 시간표 건물 이름에 해당하는 지도 건물. 못 찾으면 null */
export function findMapBuilding(timetableBuilding: string, mapBuildings: readonly Building[]): Building | null {
  const key = compact(timetableBuilding);
  const target = compact(BUILDING_ALIASES[key] ?? key);
  return mapBuildings.find((b) => compact(b.name) === target) ?? null;
}
