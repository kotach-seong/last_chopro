import { beforeEach, describe, expect, it } from 'vitest';
import { LocalAuthService, type KeyValueStorage } from '../auth/LocalAuthService';
import type { TimetableRoom } from '../timetable/types';
import { LocalReservationRepository } from './ReservationRepository';
import { reservationErrorMessage, ReservationService } from './ReservationService';
import { ReservationError, type ReservationDraft } from './types';

function memoryStorage(): KeyValueStorage {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  };
}

const ROOM: TimetableRoom = { id: '테스트관 101', campus: '전주', building: '테스트관', room: '101', classes: [] };

const draft = (over: Partial<ReservationDraft> = {}): ReservationDraft => ({
  roomId: ROOM.id,
  kind: 'lecture',
  title: '취업 특강',
  date: '2026-12-04',
  start: 16,
  end: 20,
  ...over,
});

async function codeOf(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
    return 'no error';
  } catch (error) {
    return error instanceof ReservationError ? error.code : 'other error';
  }
}

describe('ReservationService', () => {
  let storage: KeyValueStorage;
  let auth: LocalAuthService;
  let repository: LocalReservationRepository;
  let service: ReservationService;
  let now: Date;
  let ids: number;

  beforeEach(() => {
    storage = memoryStorage();
    auth = new LocalAuthService(storage);
    repository = new LocalReservationRepository(storage);
    now = new Date(2026, 11, 3, 15, 12);
    ids = 0;
    service = new ReservationService({
      repository,
      auth,
      findRoom: (id) => (id === ROOM.id ? ROOM : undefined),
      clock: () => now,
      createId: () => `r${++ids}`,
    });
  });

  const signUp = (email: string, nickname = '학생') => auth.signUp({ email, password: 'abc123', nickname });

  it('로그아웃 상태에서는 등록할 수 없다', async () => {
    expect(await codeOf(service.create(draft()))).toBe('permission-denied');
    expect(service.all()).toEqual([]);
  });

  it('등록하면 작성자와 함께 저장되고, 새로 만든 저장소에서도 읽힌다', async () => {
    await signUp('a@example.com', '에이');
    const created = await service.create(draft({ title: '  취업 특강  ' }));
    expect(created).toMatchObject({ id: 'r1', title: '취업 특강', ownerNickname: '에이' });
    expect(new LocalReservationRepository(storage).listAll()).toEqual([created]);
  });

  it('검사 규칙에 걸리면 저장하지 않는다', async () => {
    await signUp('a@example.com');
    expect(await codeOf(service.create(draft({ date: '2026-12-01' })))).toBe('past');
    expect(service.all()).toEqual([]);
  });

  it('다른 사람의 등록은 고치거나 취소할 수 없고, 기존 데이터는 그대로다', async () => {
    await signUp('a@example.com');
    const created = await service.create(draft());
    await auth.signOut();
    await signUp('b@example.com');
    expect(await codeOf(service.update(created.id, draft({ title: '가로채기' })))).toBe('permission-denied');
    expect(await codeOf(service.cancel(created.id))).toBe('permission-denied');
    expect(service.all()).toEqual([created]);
  });

  it('다른 사람이 먼저 등록한 시간에는 등록할 수 없다', async () => {
    await signUp('a@example.com');
    await service.create(draft());
    await auth.signOut();
    await signUp('b@example.com');
    expect(await codeOf(service.create(draft({ start: 18, end: 22 })))).toBe('reservation-conflict');
  });

  it('취소하면 목록에서 지워지지 않고 취소 시각이 남으며, 같은 시간을 다시 등록할 수 있다', async () => {
    await signUp('a@example.com');
    const created = await service.create(draft());
    await service.cancel(created.id);
    expect(service.all()).toHaveLength(1);
    expect(service.all()[0].cancelledAt).toBe(now.toISOString());
    expect(await codeOf(service.cancel(created.id))).toBe('not-editable');
    expect(await codeOf(service.create(draft()))).toBe('no error');
  });

  it('예정일 때 고치면 다시 검사하고, 시작한 뒤에는 취소 대신 일찍 끝낼 수 있다', async () => {
    await signUp('a@example.com');
    const created = await service.create(draft({ date: '2026-12-03', start: 16, end: 20 })); // 오늘 16:00~18:00
    expect(await codeOf(service.update(created.id, draft({ date: '2026-12-03', start: 16, end: 25 })))).toBe('too-long');

    now = new Date(2026, 11, 3, 16, 40);
    expect(await codeOf(service.cancel(created.id))).toBe('already-started');
    const ended = await service.endEarly(created.id);
    expect(ended.end).toBe(18);
    now = new Date(2026, 11, 3, 17, 0);
    expect(await codeOf(service.update(created.id, draft({ date: '2026-12-03' })))).toBe('not-editable');
  });

  it('저장에 실패하면 성공으로 처리하지 않는다', async () => {
    await signUp('a@example.com');
    storage.setItem = () => {
      throw new Error('quota exceeded');
    };
    expect(await codeOf(service.create(draft()))).toBe('save-failed');
    expect(service.all()).toEqual([]);
  });

  it('오류마다 이유를 한국어로 안내한다', () => {
    expect(reservationErrorMessage(new ReservationError('class-conflict', '자료구조 10:00~12:00'))).toBe(
      '이 시간에는 정규 수업이 있습니다 (자료구조 10:00~12:00).',
    );
    expect(reservationErrorMessage(new Error('?'))).toBe('저장하지 못했습니다. 다시 시도해 주세요.');
  });
});
