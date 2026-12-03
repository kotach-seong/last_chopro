import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LocalAuthService, type KeyValueStorage } from './LocalAuthService';
import { AuthError } from './types';

/** 테스트용 메모리 저장소 */
function memoryStorage(): KeyValueStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  };
}

const account = { email: 'Student@Example.com', password: 'abc123', nickname: ' 전북이 ' };

async function codeOf(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
    return 'no error';
  } catch (error) {
    return error instanceof AuthError ? error.code : 'other error';
  }
}

describe('LocalAuthService', () => {
  let storage: ReturnType<typeof memoryStorage>;
  let auth: LocalAuthService;

  beforeEach(() => {
    storage = memoryStorage();
    auth = new LocalAuthService(storage);
  });

  it('처음에는 로그아웃 상태', () => {
    expect(auth.getState()).toEqual({ status: 'signedOut' });
  });

  it('가입하면 바로 로그인되고, 이메일은 소문자·닉네임은 공백 제거', async () => {
    const user = await auth.signUp(account);
    expect(user).toMatchObject({ email: 'student@example.com', nickname: '전북이' });
    expect(auth.getState()).toEqual({ status: 'signedIn', user });
  });

  it('비밀번호를 그대로 저장하지 않는다', async () => {
    await auth.signUp(account);
    expect([...storage.data.values()].join()).not.toContain(account.password);
  });

  it('같은 이메일로 두 번 가입할 수 없다', async () => {
    await auth.signUp(account);
    expect(await codeOf(auth.signUp({ ...account, email: 'student@example.com' }))).toBe('auth/email-already-in-use');
  });

  it('짧은 비밀번호·잘못된 이메일은 저장 단계에서도 거절한다', async () => {
    expect(await codeOf(auth.signUp({ ...account, password: '12345' }))).toBe('auth/weak-password');
    expect(await codeOf(auth.signUp({ ...account, email: 'nope' }))).toBe('auth/invalid-email');
  });

  it('로그아웃 후 맞는 비밀번호로 다시 로그인할 수 있다', async () => {
    await auth.signUp(account);
    await auth.signOut();
    expect(auth.getState()).toEqual({ status: 'signedOut' });
    const user = await auth.signIn({ email: 'student@example.com', password: 'abc123' });
    expect(user.nickname).toBe('전북이');
  });

  it('틀린 비밀번호와 없는 이메일은 같은 오류로 거절한다', async () => {
    await auth.signUp(account);
    await auth.signOut();
    expect(await codeOf(auth.signIn({ email: 'student@example.com', password: 'wrong1' }))).toBe('auth/invalid-credential');
    expect(await codeOf(auth.signIn({ email: 'nobody@example.com', password: 'abc123' }))).toBe('auth/invalid-credential');
    expect(auth.getState()).toEqual({ status: 'signedOut' });
  });

  it('새로 만들어도(새로고침) 저장된 로그인 상태를 이어 간다', async () => {
    const user = await auth.signUp(account);
    expect(new LocalAuthService(storage).getState()).toEqual({ status: 'signedIn', user });
  });

  it('상태가 바뀔 때마다 구독자에게 알리고, 구독을 끊으면 더 알리지 않는다', async () => {
    const listener = vi.fn();
    const unsubscribe = auth.subscribe(listener);
    await auth.signUp(account);
    await auth.signOut();
    expect(listener).toHaveBeenCalledTimes(2);
    unsubscribe();
    await auth.signIn({ email: account.email, password: account.password });
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('저장에 실패하면 로그인된 것처럼 바꾸지 않는다', async () => {
    storage.setItem = () => {
      throw new Error('QuotaExceededError');
    };
    expect(await codeOf(auth.signUp(account))).toBe('auth/network-request-failed');
    expect(auth.getState()).toEqual({ status: 'signedOut' });
  });
});
