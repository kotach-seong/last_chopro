export interface RoomRef {
  campus: string;
  /** 띄어쓰기를 뺀 건물 이름 (예: 공과대학5호관) */
  building: string;
  /** 호실. PDF에 호실이 빠져 있으면 null */
  room: string | null;
}

/** 호실 번호처럼 보이는 조각: 507, 509-1, B111, 101호 */
const ROOM_NUMBER = /^[A-Za-z]?\d+[A-Za-z]?(-\d+)?호?$/;

/**
 * 강의실 칸 하나를 해석합니다. 강의실이 여러 개면 "캠퍼스:" 가 여러 번 나옴
 *   "전주:공과대학 9호관 301 전주:공과대학 8호관 302"
 *   → [{ 전주, 공과대학9호관, 301 }, { 전주, 공과대학8호관, 302 }]
 * 칸이 비었거나 ':'만 있으면 빈 배열
 */
export function parseRooms(text: string): RoomRef[] {
  const rooms: RoomRef[] = [];
  const pattern = /([가-힣A-Za-z]+)\s*:\s*([^:]*?)(?=\s+[가-힣A-Za-z]+\s*:|[\s:,]*$)/g;
  for (const match of joinCampusNames(text).matchAll(pattern)) {
    const room = toRoom(match[1], match[2]);
    if (room) rooms.push(room);
  }
  return rooms;
}

const CAMPUSES = ['전주', '익산', '고창', '남원', '새만금'];

/** 줄바꿈 때문에 '전 주:'처럼 떨어진 캠퍼스 이름을 붙입니다. */
function joinCampusNames(text: string): string {
  let result = text;
  for (const campus of CAMPUSES) {
    result = result.replace(new RegExp(`${[...campus].join('\\s*')}\\s*:`, 'g'), `${campus}:`);
  }
  return result;
}

function toRoom(campus: string, body: string): RoomRef | null {
  const tokens = body.replace(/,/g, ' ').split(/\s+/).filter(Boolean);
  if (!tokens.length) return null;
  const last = tokens[tokens.length - 1];
  const hasNumber = tokens.length > 1 && ROOM_NUMBER.test(last);
  return {
    campus,
    building: (hasNumber ? tokens.slice(0, -1) : tokens).join(''),
    room: hasNumber ? last.replace(/호$/, '') : null,
  };
}
