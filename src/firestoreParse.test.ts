import { describe, expect, it } from 'vitest';
import { parseFavorites } from './favorites/FirestoreFavoriteRepository';
import { parseReservation } from './reservations/FirestoreReservationRepository';

const valid = {
  id: 'r1',
  ownerId: 'A',
  ownerNickname: '공대생',
  roomId: '공과대학7호관 204',
  kind: 'club',
  title: '동아리 회의',
  date: '2026-12-11',
  start: 15,
  end: 19,
  createdAt: '2026-12-10T01:00:00.000Z',
  updatedAt: '2026-12-10T01:00:00.000Z',
};

describe('parseReservation', () => {
  it('올바른 문서는 Reservation으로 (문서 id를 씀)', () => {
    expect(parseReservation('r1', valid)).toEqual(valid);
    expect(parseReservation('r1', { ...valid, cancelledAt: '2026-12-10T02:00:00.000Z' })?.cancelledAt).toBe(
      '2026-12-10T02:00:00.000Z',
    );
  });

  it.each([
    ['주인 없음', { ownerId: undefined }],
    ['모르는 종류', { kind: 'party' }],
    ['시간 범위 밖', { end: 40 }],
    ['끝이 시작보다 앞', { start: 10, end: 10 }],
    ['칸이 정수가 아님', { start: 1.5 }],
    ['취소 시각 모양이 틀림', { cancelledAt: 123 }],
  ])('모양이 틀린 문서(%s)는 버림', (_name, patch) => {
    expect(parseReservation('r1', { ...valid, ...patch })).toBeNull();
  });
});

describe('parseFavorites', () => {
  it('추가한 순서대로 강의실 id만, 문서 id와 roomId가 다르면 버림', () => {
    expect(
      parseFavorites([
        { id: '114', data: { roomId: '114', addedAt: '2026-12-10T02:00:00Z' } },
        { id: '107', data: { roomId: '107', addedAt: '2026-12-10T01:00:00Z' } },
        { id: '999', data: { roomId: '000', addedAt: '2026-12-10T03:00:00Z' } },
      ]),
    ).toEqual(['107', '114']);
  });
});
