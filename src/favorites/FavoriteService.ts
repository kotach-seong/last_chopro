/**
 * 즐겨찾기 규칙
 * - 로그인한 사용자만, 자기 즐겨찾기만 바꿀 수 있음 (Firebase 연결 후에는 Security Rules로도 막음)
 * - 시간표에 있는 강의실만 추가 가능
 * - 한 사람당 최대 20개
 */
import type { AuthService } from '../auth/types';
import type { FavoriteRepository } from './FavoriteRepository';

export const MAX_FAVORITES = 20;

export type FavoriteErrorCode = 'permission-denied' | 'not-found' | 'limit-exceeded' | 'save-failed';

export class FavoriteError extends Error {
  readonly code: FavoriteErrorCode;

  constructor(code: FavoriteErrorCode) {
    super(code);
    this.name = 'FavoriteError';
    this.code = code;
  }
}

const MESSAGES: Record<FavoriteErrorCode, string> = {
  'permission-denied': '로그인해야 즐겨찾기를 쓸 수 있습니다.',
  'not-found': '시간표에 없는 강의실입니다.',
  'limit-exceeded': `즐겨찾기는 최대 ${MAX_FAVORITES}개까지 저장할 수 있습니다.`,
  'save-failed': '즐겨찾기를 저장하지 못했습니다. 다시 시도해 주세요.',
};

export function favoriteErrorMessage(error: unknown): string {
  return MESSAGES[error instanceof FavoriteError ? error.code : 'save-failed'];
}

const EMPTY: readonly string[] = [];

export class FavoriteService {
  private readonly repository: FavoriteRepository;
  private readonly auth: AuthService;
  private readonly isKnownRoom: (roomId: string) => boolean;

  constructor(repository: FavoriteRepository, auth: AuthService, isKnownRoom: (roomId: string) => boolean) {
    this.repository = repository;
    this.auth = auth;
    this.isKnownRoom = isKnownRoom;
  }

  /** 지금 로그인한 사용자의 즐겨찾기. 로그아웃 상태면 빈 목록 */
  list = (): readonly string[] => {
    const state = this.auth.getState();
    return state.status === 'signedIn' ? this.repository.list(state.user.uid) : EMPTY;
  };

  /** 로그인 상태나 즐겨찾기가 바뀌면 알림 */
  subscribe = (listener: () => void): (() => void) => {
    const offAuth = this.auth.subscribe(listener);
    const offRepo = this.repository.subscribe(listener);
    return () => {
      offAuth();
      offRepo();
    };
  };

  /** 즐겨찾기에 있으면 빼고, 없으면 넣음. 결과로 추가됐는지 알려 줌 */
  async toggle(roomId: string): Promise<boolean> {
    const state = this.auth.getState();
    if (state.status !== 'signedIn') throw new FavoriteError('permission-denied');
    const uid = state.user.uid;
    const current = this.repository.list(uid);

    try {
      if (current.includes(roomId)) {
        await this.repository.remove(uid, roomId);
        return false;
      }
    } catch {
      throw new FavoriteError('save-failed');
    }

    if (!this.isKnownRoom(roomId)) throw new FavoriteError('not-found');
    if (current.length >= MAX_FAVORITES) throw new FavoriteError('limit-exceeded');
    try {
      await this.repository.add(uid, roomId);
      return true;
    } catch {
      throw new FavoriteError('save-failed');
    }
  }
}
