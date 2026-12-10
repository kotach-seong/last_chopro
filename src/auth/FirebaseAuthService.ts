/**
 * Firebase Authentication(이메일·비밀번호)으로 로그인하는 구현
 *
 * - `AuthService` 약속을 그대로 지키므로 화면(AuthDialog, AuthArea, App)은 바뀌지 않음
 * - [Observer] Firebase가 알려 주는 로그인 변화(onAuthStateChanged)를 받아,
 *   이 서비스를 subscribe한 화면들에 다시 알림 (LocalAuthService와 같은 방식)
 * - 닉네임은 Firebase 사용자 프로필의 displayName에 저장
 * - Firebase 오류 코드는 앱이 아는 오류 코드(`AuthErrorCode`)로 바꿔서 던짐
 *
 * Firebase 함수는 `FirebaseAuthApi`로 한 번 감싸서 받음 → 테스트에서는 가짜 API를 넣어 네트워크 없이 검사
 */
import {
  createUserWithEmailAndPassword,
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import type { FirebaseApp } from 'firebase/app';
import { AuthError, type AuthErrorCode, type AuthService, type AuthState, type AuthUser } from './types';

/** 이 서비스가 쓰는 Firebase 사용자 정보 (Firebase의 User 중 필요한 부분) */
export interface FirebaseUserLike {
  uid: string;
  email: string | null;
  displayName: string | null;
}

/** 이 서비스가 쓰는 Firebase Authentication 기능 */
export interface FirebaseAuthApi {
  onChange(callback: (user: FirebaseUserLike | null) => void): () => void;
  createUser(email: string, password: string): Promise<FirebaseUserLike>;
  setDisplayName(user: FirebaseUserLike, displayName: string): Promise<void>;
  signIn(email: string, password: string): Promise<FirebaseUserLike>;
  signOut(): Promise<void>;
}

/** 실제 Firebase SDK를 `FirebaseAuthApi` 모양으로 감쌈 */
export function firebaseAuthApi(app: FirebaseApp): FirebaseAuthApi {
  const auth = getAuth(app);
  return {
    onChange: (callback) => onAuthStateChanged(auth, callback),
    createUser: async (email, password) => (await createUserWithEmailAndPassword(auth, email, password)).user,
    setDisplayName: (user, displayName) => updateProfile(user as User, { displayName }),
    signIn: async (email, password) => (await signInWithEmailAndPassword(auth, email, password)).user,
    signOut: () => signOut(auth),
  };
}

/** Firebase 오류 코드 → 앱의 오류 코드 */
const ERROR_CODES: Record<string, AuthErrorCode> = {
  'auth/invalid-email': 'auth/invalid-email',
  'auth/missing-email': 'auth/invalid-email',
  'auth/email-already-in-use': 'auth/email-already-in-use',
  'auth/weak-password': 'auth/weak-password',
  'auth/missing-password': 'auth/weak-password',
  'auth/password-does-not-meet-requirements': 'auth/weak-password',
  // 가입 여부를 알려 주지 않기 위해 "없는 계정"과 "틀린 비밀번호"를 같은 오류로 묶음
  'auth/invalid-credential': 'auth/invalid-credential',
  'auth/invalid-login-credentials': 'auth/invalid-credential',
  'auth/user-not-found': 'auth/invalid-credential',
  'auth/wrong-password': 'auth/invalid-credential',
  'auth/user-disabled': 'auth/invalid-credential',
  'auth/network-request-failed': 'auth/network-request-failed',
  'auth/too-many-requests': 'auth/too-many-requests',
};

export function toAuthError(error: unknown): AuthError {
  if (error instanceof AuthError) return error;
  const code = typeof error === 'object' && error !== null && 'code' in error ? String(error.code) : '';
  const mapped = ERROR_CODES[code];
  if (!mapped) console.error('[auth] 처리하지 않은 Firebase 오류', error);
  return new AuthError(mapped ?? 'auth/unknown', code || undefined);
}

/** 닉네임이 아직 없으면(가입 직후 등) 이메일 앞부분을 대신 보여 줌 */
function toUser(user: FirebaseUserLike, nickname?: string): AuthUser {
  const email = user.email ?? '';
  return { uid: user.uid, email, nickname: nickname ?? user.displayName ?? email.split('@')[0] };
}

export class FirebaseAuthService implements AuthService {
  private readonly api: FirebaseAuthApi;
  private readonly listeners = new Set<() => void>();
  /** Firebase가 저장된 로그인 정보를 확인하기 전까지는 loading */
  private state: AuthState = { status: 'loading' };

  constructor(api: FirebaseAuthApi) {
    this.api = api;
    // 새로고침해도 로그인 유지: Firebase가 브라우저에 저장한 로그인 정보를 확인한 뒤 알려 줌
    this.api.onChange((user) => {
      this.setState(user ? { status: 'signedIn', user: toUser(user) } : { status: 'signedOut' });
    });
  }

  getState = (): AuthState => this.state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  async signUp({ email, password, nickname }: { email: string; password: string; nickname: string }): Promise<AuthUser> {
    let created: FirebaseUserLike;
    try {
      created = await this.api.createUser(email.trim(), password);
    } catch (error) {
      throw toAuthError(error);
    }
    const name = nickname.trim();
    try {
      await this.api.setDisplayName(created, name);
    } catch (error) {
      // 계정은 이미 만들어졌으므로 가입 자체를 실패로 돌리지 않음. 닉네임은 이메일 앞부분으로 보임
      console.error('[auth] 닉네임 저장 실패', error);
      return this.publish(created);
    }
    return this.publish(created, name);
  }

  async signIn({ email, password }: { email: string; password: string }): Promise<AuthUser> {
    try {
      return this.publish(await this.api.signIn(email.trim(), password));
    } catch (error) {
      throw toAuthError(error);
    }
  }

  async signOut(): Promise<void> {
    try {
      await this.api.signOut();
    } catch (error) {
      throw toAuthError(error);
    }
    this.setState({ status: 'signedOut' });
  }

  /** 가입·로그인 직후 바로 화면에 반영 (Firebase의 알림을 기다리지 않음) */
  private publish(user: FirebaseUserLike, nickname?: string): AuthUser {
    const next = toUser(user, nickname);
    this.setState({ status: 'signedIn', user: next });
    return next;
  }

  private setState(next: AuthState): void {
    // 가입 직후 Firebase 알림에 닉네임이 아직 없을 수 있어, 이미 아는 닉네임은 유지
    if (
      next.status === 'signedIn' &&
      this.state.status === 'signedIn' &&
      this.state.user.uid === next.user.uid &&
      next.user.nickname === next.user.email.split('@')[0]
    ) {
      next = { status: 'signedIn', user: { ...next.user, nickname: this.state.user.nickname } };
    }
    this.state = next;
    for (const listener of this.listeners) listener();
  }
}
