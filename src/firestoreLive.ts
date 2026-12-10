/**
 * 로그인한 동안만 Firestore 목록을 실시간으로 받아 두는 도우미 (Firestore 저장소들이 함께 씀)
 *
 * - Security Rules가 로그인하지 않은 읽기를 거절하므로, 로그인하면 구독을 시작하고 로그아웃하면 끊음
 * - 받은 목록은 메모리에 들고 있다가 같은 배열을 돌려줌 (useSyncExternalStore가 요구하는 방식)
 * - [Observer] 목록이 바뀌면 subscribe한 쪽(서비스 → 화면)에 알림
 */
import type { AuthService, AuthUser } from './auth/types';

/** 사용자에 맞는 실시간 구독을 시작하고, 끊는 함수를 돌려줌 */
export type StartListening<T> = (
  user: AuthUser,
  onData: (items: readonly T[]) => void,
  onError: (error: unknown) => void,
) => () => void;

const EMPTY: readonly never[] = [];

export type LiveStatus = 'idle' | 'loading' | 'ready' | 'error';

export class LiveList<T> {
  private items: readonly T[] = EMPTY;
  private uid: string | null = null;
  private stop: (() => void) | null = null;
  private readonly listeners = new Set<() => void>();
  status: LiveStatus = 'idle';

  constructor(auth: AuthService, start: StartListening<T>) {
    const sync = () => {
      const state = auth.getState();
      const nextUid = state.status === 'signedIn' ? state.user.uid : null;
      if (nextUid === this.uid) return;
      this.stop?.();
      this.stop = null;
      this.uid = nextUid;
      this.items = EMPTY;
      this.status = nextUid ? 'loading' : 'idle';
      if (state.status === 'signedIn') {
        this.stop = start(
          state.user,
          (items) => {
            this.items = items;
            this.status = 'ready';
            this.notify();
          },
          (error) => {
            // 읽기가 거절되거나 끊기면 빈 목록으로 두고 상태만 표시 (오래된 값을 사실처럼 보여 주지 않음)
            console.error('[firestore] 실시간 목록을 받지 못함', error);
            this.items = EMPTY;
            this.status = 'error';
            this.notify();
          },
        );
      }
      this.notify();
    };
    auth.subscribe(sync);
    sync();
  }

  /** 지금 로그인한 사용자의 것이면 목록, 아니면 빈 목록 */
  get(uid?: string): readonly T[] {
    return uid === undefined || uid === this.uid ? this.items : EMPTY;
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  private notify(): void {
    for (const listener of this.listeners) listener();
  }
}
