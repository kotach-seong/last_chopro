import { describe, expect, it, vi } from 'vitest';
import { FirebaseAuthService, toAuthError, type FirebaseAuthApi, type FirebaseUserLike } from './FirebaseAuthService';
import { AuthError } from './types';

/** Firebase 대신 쓰는 가짜 API. 계정은 메모리에, 오류는 Firebase와 같은 code로 던짐 */
function fakeApi() {
  const accounts = new Map<string, { password: string; user: FirebaseUserLike }>();
  let notify: (user: FirebaseUserLike | null) => void = () => {};
  const fail = (code: string) => Object.assign(new Error(code), { code });
  const api: FirebaseAuthApi & { emit: typeof notify; failNextSignIn?: string } = {
    onChange: (callback) => {
      notify = callback;
      return () => {};
    },
    emit: (user) => notify(user),
    createUser: async (email, password) => {
      if (accounts.has(email)) throw fail('auth/email-already-in-use');
      if (password.length < 6) throw fail('auth/weak-password');
      const user = { uid: `uid-${accounts.size + 1}`, email, displayName: null };
      accounts.set(email, { password, user });
      return user;
    },
    setDisplayName: async (user, displayName) => {
      user.displayName = displayName;
    },
    signIn: async (email, password) => {
      if (api.failNextSignIn) throw fail(api.failNextSignIn);
      const account = accounts.get(email);
      if (!account || account.password !== password) throw fail('auth/invalid-credential');
      return account.user;
    },
    signOut: async () => {},
  };
  return api;
}

const codeOf = (promise: Promise<unknown>) =>
  promise.then(
    () => 'ok',
    (error: unknown) => (error instanceof AuthError ? error.code : 'not AuthError'),
  );

describe('FirebaseAuthService', () => {
  it('Firebase가 저장된 로그인을 확인하기 전에는 loading, 확인 후 결과를 알림', () => {
    const api = fakeApi();
    const auth = new FirebaseAuthService(api);
    const listener = vi.fn();
    auth.subscribe(listener);

    expect(auth.getState()).toEqual({ status: 'loading' });
    api.emit({ uid: 'u1', email: 'a@jbnu.ac.kr', displayName: '빈강' });

    expect(auth.getState()).toEqual({
      status: 'signedIn',
      user: { uid: 'u1', email: 'a@jbnu.ac.kr', nickname: '빈강' },
    });
    expect(listener).toHaveBeenCalledTimes(1);

    api.emit(null);
    expect(auth.getState()).toEqual({ status: 'signedOut' });
  });

  it('가입하면 닉네임을 프로필에 저장하고 바로 로그인 상태가 됨', async () => {
    const api = fakeApi();
    const auth = new FirebaseAuthService(api);
    api.emit(null);

    const user = await auth.signUp({ email: ' new@jbnu.ac.kr ', password: 'secret1', nickname: ' 공대생 ' });

    expect(user).toEqual({ uid: 'uid-1', email: 'new@jbnu.ac.kr', nickname: '공대생' });
    expect(auth.getState()).toEqual({ status: 'signedIn', user });
  });

  it('가입 직후 Firebase 알림에 닉네임이 아직 없어도 화면의 닉네임은 유지', async () => {
    const api = fakeApi();
    const auth = new FirebaseAuthService(api);
    api.emit(null);
    await auth.signUp({ email: 'b@jbnu.ac.kr', password: 'secret1', nickname: '공대생' });

    api.emit({ uid: 'uid-1', email: 'b@jbnu.ac.kr', displayName: null });

    expect(auth.getState()).toMatchObject({ user: { nickname: '공대생' } });
  });

  it('닉네임 저장이 실패해도 가입은 성공으로 두고 이메일 앞부분을 닉네임으로 보여 줌', async () => {
    const api = fakeApi();
    api.setDisplayName = async () => {
      throw new Error('offline');
    };
    const auth = new FirebaseAuthService(api);
    vi.spyOn(console, 'error').mockImplementation(() => {});

    const user = await auth.signUp({ email: 'c@jbnu.ac.kr', password: 'secret1', nickname: '공대생' });

    expect(user.nickname).toBe('c');
  });

  it('Firebase 오류를 앱의 오류 코드로 바꿔서 던지고, 로그인 상태는 바뀌지 않음', async () => {
    const api = fakeApi();
    const auth = new FirebaseAuthService(api);
    api.emit(null);
    await auth.signUp({ email: 'd@jbnu.ac.kr', password: 'secret1', nickname: '공대생' });
    await auth.signOut();

    expect(await codeOf(auth.signUp({ email: 'd@jbnu.ac.kr', password: 'secret1', nickname: '다른' }))).toBe(
      'auth/email-already-in-use',
    );
    expect(await codeOf(auth.signIn({ email: 'd@jbnu.ac.kr', password: 'wrong!!' }))).toBe('auth/invalid-credential');
    api.failNextSignIn = 'auth/too-many-requests';
    expect(await codeOf(auth.signIn({ email: 'd@jbnu.ac.kr', password: 'secret1' }))).toBe('auth/too-many-requests');
    expect(auth.getState()).toEqual({ status: 'signedOut' });
  });

  it('로그아웃하면 signedOut', async () => {
    const api = fakeApi();
    const auth = new FirebaseAuthService(api);
    api.emit({ uid: 'u1', email: 'a@jbnu.ac.kr', displayName: '빈강' });

    await auth.signOut();

    expect(auth.getState()).toEqual({ status: 'signedOut' });
  });
});

describe('toAuthError', () => {
  it.each([
    ['auth/user-not-found', 'auth/invalid-credential'],
    ['auth/wrong-password', 'auth/invalid-credential'],
    ['auth/invalid-login-credentials', 'auth/invalid-credential'],
    ['auth/password-does-not-meet-requirements', 'auth/weak-password'],
    ['auth/network-request-failed', 'auth/network-request-failed'],
  ])('%s → %s', (firebaseCode, expected) => {
    expect(toAuthError({ code: firebaseCode }).code).toBe(expected);
  });

  it('모르는 오류는 unknown으로', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(toAuthError(new Error('boom')).code).toBe('auth/unknown');
    expect(toAuthError({ code: 'auth/operation-not-allowed' }).code).toBe('auth/unknown');
  });
});
