export interface Building {
  id: string;
  name: string;
  /** [경도, 위도] */
  center: [number, number];
  /** GeoJSON MultiPolygon 좌표 (같은 이름 건물이 여러 동이면 여러 개) */
  polygons: [number, number][][][];
}

/** 학생들이 자주 쓰는 줄임말 → 정식 이름 */
const ALIASES: [string, string][] = [
  ['농생대', '농업생명과학대학'],
  ['자연대', '자연과학대학'],
  ['사회대', '사회과학대학'],
  ['생과대', '생활과학대학'],
  ['인문대', '인문대학'],
  ['사범대', '사범대학'],
  ['예술대', '예술대학'],
  ['공대', '공과대학'],
  ['상대', '상과대학'],
  ['법대', '법과대학'],
  ['치대', '치과대학'],
  ['의대', '의과대학'],
  ['약대', '약학대학'],
  ['농대', '농업생명과학대학'],
  ['중도', '중앙도서관'],
];

/** 띄어쓰기·대소문자를 무시하고 비교하기 위한 형태로 바꿉니다. */
export function normalize(text: string): string {
  return text.replace(/\s+/g, '').toLowerCase();
}

/** 검색어 안의 줄임말을 정식 이름으로 바꿉니다. (예: "공대7호관" → "공과대학7호관") */
export function expandAliases(query: string): string {
  let result = normalize(query);
  for (const [short, full] of ALIASES) {
    if (result.includes(full)) continue;
    if (result.startsWith(short)) {
      result = full + result.slice(short.length);
      break;
    }
  }
  return result;
}

/**
 * 건물 이름으로 검색합니다.
 * 이름이 검색어로 시작하는 건물을 먼저, 그다음 검색어를 포함하는 건물을 보여 줍니다.
 */
export function searchBuildings(buildings: readonly Building[], query: string, limit = 8): Building[] {
  const raw = normalize(query);
  if (!raw) return [];
  const keys = [...new Set([raw, expandAliases(query)])];

  const scored: { building: Building; score: number }[] = [];
  for (const building of buildings) {
    const name = normalize(building.name);
    let score = -1;
    for (const key of keys) {
      if (name.startsWith(key)) score = Math.max(score, 2);
      else if (name.includes(key)) score = Math.max(score, 1);
    }
    if (score >= 0) scored.push({ building, score });
  }

  return scored
    .sort((a, b) => b.score - a.score || a.building.name.localeCompare(b.building.name, 'ko'))
    .slice(0, limit)
    .map((item) => item.building);
}
