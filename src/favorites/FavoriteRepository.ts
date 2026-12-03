/**
 * [Repository] 즐겨찾기 데이터를 어디에 어떻게 저장하는지 감추는 층
 *
 * 화면과 규칙(FavoriteService)은 이 약속만 알고, 실제 저장 위치는 모릅니다.
 * 지금은 이 PC 브라우저(localStorage)에 저장하는 LocalFavoriteRepository,
 * 나중에 Firestore 구현으로 바꿔 끼웁니다.
 */
import type { KeyValueStorage } from '../auth/LocalAuthService';

export interface FavoriteRepository {
  /** 사용자의 즐겨찾기 강의실 id (추가한 순서). 바뀌기 전까지 같은 배열을 돌려줌 */
  list(uid: string): readonly string[];
  add(uid: string, roomId: string): Promise<void>;
  remove(uid: string, roomId: string): Promise<void>;
  /** 즐겨찾기가 바뀔 때마다 알림 */
  subscribe(listener: () => void): () => void;
}

interface StoredFavorite {
  roomId: string;
  addedAt: string;
}

const KEY = 'jbnu-classroom.favorites';

export class LocalFavoriteRepository implements FavoriteRepository {
  private readonly storage: KeyValueStorage;
  private readonly listeners = new Set<() => void>();
  /** useSyncExternalStore가 같은 배열을 받도록 사용자별로 결과를 기억해 둠 */
  private cache = new Map<string, readonly string[]>();

  constructor(storage: KeyValueStorage) {
    this.storage = storage;
  }

  list(uid: string): readonly string[] {
    let ids = this.cache.get(uid);
    if (!ids) {
      ids = (this.readAll()[uid] ?? []).map((f) => f.roomId);
      this.cache.set(uid, ids);
    }
    return ids;
  }

  async add(uid: string, roomId: string): Promise<void> {
    const all = this.readAll();
    const mine = all[uid] ?? [];
    if (mine.some((f) => f.roomId === roomId)) return;
    this.writeAll({ ...all, [uid]: [...mine, { roomId, addedAt: new Date().toISOString() }] });
  }

  async remove(uid: string, roomId: string): Promise<void> {
    const all = this.readAll();
    this.writeAll({ ...all, [uid]: (all[uid] ?? []).filter((f) => f.roomId !== roomId) });
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  private readAll(): Record<string, StoredFavorite[]> {
    try {
      const parsed: unknown = JSON.parse(this.storage.getItem(KEY) ?? '{}');
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, StoredFavorite[]>) : {};
    } catch {
      return {};
    }
  }

  /** 저장에 실패하면 예외가 그대로 올라가서, 화면이 성공처럼 표시하지 않음 */
  private writeAll(all: Record<string, StoredFavorite[]>): void {
    this.storage.setItem(KEY, JSON.stringify(all));
    this.cache = new Map();
    for (const listener of this.listeners) listener();
  }
}
