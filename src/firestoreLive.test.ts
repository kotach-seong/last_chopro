import { describe, expect, it, vi } from 'vitest';
import type { AuthService, AuthState } from './auth/types';
import { LiveList, type StartListening } from './firestoreLive';
import { withTimeout } from './firebase';

function fakeAuth(initial: AuthState) {
  let state = initial;
  const listeners = new Set<() => void>();
  const auth: AuthService & { set(next: AuthState): void } = {
    getState: () => state,
    subscribe: (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    signUp: vi.fn(),
    signIn: vi.fn(),
    signOut: vi.fn(),
    set(next) {
      state = next;
      for (const l of listeners) l();
    },
  };
  return auth;
}

const userA = { uid: 'A', email: 'a@x.kr', nickname: 'A' };
const userB = { uid: 'B', email: 'b@x.kr', nickname: 'B' };

describe('LiveList', () => {
  it('로그인하면 그 사용자로 구독을 시작하고, 로그아웃하면 끊고 목록을 비움', () => {
    const auth = fakeAuth({ status: 'signedOut' });
    const stop = vi.fn();
    let push: (items: readonly string[]) => void = () => {};
    const start = vi.fn<StartListening<string>>((_user, onData) => {
      push = onData;
      return stop;
    });
    const live = new LiveList(auth, start);

    expect(start).not.toHaveBeenCalled();
    expect(live.status).toBe('idle');

    auth.set({ status: 'signedIn', user: userA });
    expect(start).toHaveBeenCalledWith(userA, expect.any(Function), expect.any(Function));
    expect(live.status).toBe('loading');

    push(['107']);
    expect(live.get('A')).toEqual(['107']);
    expect(live.get('B')).toEqual([]); // 다른 사용자의 목록은 주지 않음
    expect(live.status).toBe('ready');

    auth.set({ status: 'signedOut' });
    expect(stop).toHaveBeenCalledTimes(1);
    expect(live.get('A')).toEqual([]);
  });

  it('다른 계정으로 바뀌면 이전 구독을 끊고 새로 시작', () => {
    const auth = fakeAuth({ status: 'signedIn', user: userA });
    const stops = [vi.fn(), vi.fn()];
    let calls = 0;
    const start = vi.fn<StartListening<string>>(() => stops[calls++]);
    new LiveList(auth, start);

    auth.set({ status: 'signedIn', user: userB });

    expect(stops[0]).toHaveBeenCalledTimes(1);
    expect(start).toHaveBeenLastCalledWith(userB, expect.any(Function), expect.any(Function));
  });

  it('같은 사용자로 상태 알림이 다시 와도 구독을 다시 만들지 않음', () => {
    const auth = fakeAuth({ status: 'signedIn', user: userA });
    const start = vi.fn<StartListening<string>>(() => () => {});
    new LiveList(auth, start);

    auth.set({ status: 'signedIn', user: { ...userA, nickname: '바뀐 닉네임' } });

    expect(start).toHaveBeenCalledTimes(1);
  });

  it('읽기가 거절되면 빈 목록과 error 상태, 구독자에게 알림', () => {
    const auth = fakeAuth({ status: 'signedIn', user: userA });
    let fail: (e: unknown) => void = () => {};
    const live = new LiveList<string>(auth, (_u, onData, onError) => {
      onData(['old']);
      fail = onError;
      return () => {};
    });
    const listener = vi.fn();
    live.subscribe(listener);
    vi.spyOn(console, 'error').mockImplementation(() => {});

    fail(Object.assign(new Error('denied'), { code: 'permission-denied' }));

    expect(live.get()).toEqual([]);
    expect(live.status).toBe('error');
    expect(listener).toHaveBeenCalled();
  });

  it('바뀌지 않았으면 같은 배열을 돌려줌 (화면이 쓸데없이 다시 그려지지 않게)', () => {
    const auth = fakeAuth({ status: 'signedOut' });
    const live = new LiveList<string>(auth, () => () => {});
    expect(live.get('A')).toBe(live.get('B'));
  });
});

describe('withTimeout', () => {
  it('시간 안에 끝나면 결과를 그대로', async () => {
    await expect(withTimeout(Promise.resolve(1), 50)).resolves.toBe(1);
  });

  it('끝나지 않는 쓰기는 실패로 바꿈 (저장 중에 멈추지 않게)', async () => {
    await expect(withTimeout(new Promise(() => {}), 10)).rejects.toThrow('timeout');
  });
});
