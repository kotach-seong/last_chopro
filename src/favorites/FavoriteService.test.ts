import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LocalAuthService, type KeyValueStorage } from '../auth/LocalAuthService';
import { LocalFavoriteRepository } from './FavoriteRepository';
import { FavoriteError, FavoriteService, MAX_FAVORITES } from './FavoriteService';

function memoryStorage(): KeyValueStorage {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  };
}

const ROOMS = new Set(['진수당 362', '공과대학7호관 204', ...Array.from({ length: 30 }, (_, i) => `테스트관 ${i}`)]);

async function codeOf(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
    return 'no error';
  } catch (error) {
    return error instanceof FavoriteError ? error.code : 'other error';
  }
}

describe('FavoriteService', () => {
  let storage: KeyValueStorage;
  let auth: LocalAuthService;
  let repository: LocalFavoriteRepository;
  let favorites: FavoriteService;

  beforeEach(() => {
    storage = memoryStorage();
    auth = new LocalAuthService(storage);
    repository = new LocalFavoriteRepository(storage);
    favorites = new FavoriteService(repository, auth, (id) => ROOMS.has(id));
  });

  const signUp = (email: string) => auth.signUp({ email, password: 'abc123', nickname: '학생' });

  it('로그아웃 상태에서는 목록이 비어 있고, 추가하면 거절한다', async () => {
    expect(favorites.list()).toEqual([]);
    expect(await codeOf(favorites.toggle('진수당 362'))).toBe('permission-denied');
  });

  it('누를 때마다 추가와 해제를 번갈아 한다', async () => {
    await signUp('a@example.com');
    expect(await favorites.toggle('진수당 362')).toBe(true);
    expect(favorites.list()).toEqual(['진수당 362']);
    expect(await favorites.toggle('진수당 362')).toBe(false);
    expect(favorites.list()).toEqual([]);
  });

  it('시간표에 없는 강의실은 추가할 수 없다', async () => {
    await signUp('a@example.com');
    expect(await codeOf(favorites.toggle('없는관 999'))).toBe('not-found');
  });

  it(`최대 ${MAX_FAVORITES}개까지만 저장한다`, async () => {
    await signUp('a@example.com');
    for (let i = 0; i < MAX_FAVORITES; i++) await favorites.toggle(`테스트관 ${i}`);
    expect(await codeOf(favorites.toggle('진수당 362'))).toBe('limit-exceeded');
    expect(favorites.list()).toHaveLength(MAX_FAVORITES);
  });

  it('로그아웃 후 다시 로그인해도 유지되고, 다른 사용자에게는 보이지 않는다', async () => {
    await signUp('a@example.com');
    await favorites.toggle('진수당 362');
    await auth.signOut();
    expect(favorites.list()).toEqual([]);

    await signUp('b@example.com');
    expect(favorites.list()).toEqual([]);
    await auth.signOut();

    await auth.signIn({ email: 'a@example.com', password: 'abc123' });
    expect(favorites.list()).toEqual(['진수당 362']);
  });

  it('새로고침(새 인스턴스) 후에도 유지된다', async () => {
    await signUp('a@example.com');
    await favorites.toggle('공과대학7호관 204');
    const reloaded = new FavoriteService(new LocalFavoriteRepository(storage), new LocalAuthService(storage), (id) => ROOMS.has(id));
    expect(reloaded.list()).toEqual(['공과대학7호관 204']);
  });

  it('바뀌지 않으면 같은 배열을 돌려준다 (화면이 불필요하게 다시 그려지지 않게)', async () => {
    await signUp('a@example.com');
    await favorites.toggle('진수당 362');
    expect(favorites.list()).toBe(favorites.list());
  });

  it('로그인·즐겨찾기 변화를 구독자에게 알린다', async () => {
    const listener = vi.fn();
    favorites.subscribe(listener);
    await signUp('a@example.com'); // 로그인 알림
    await favorites.toggle('진수당 362'); // 즐겨찾기 알림
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('저장에 실패하면 추가된 것처럼 바꾸지 않는다', async () => {
    await signUp('a@example.com');
    storage.setItem = () => {
      throw new Error('QuotaExceededError');
    };
    expect(await codeOf(favorites.toggle('진수당 362'))).toBe('save-failed');
    expect(favorites.list()).toEqual([]);
  });
});
