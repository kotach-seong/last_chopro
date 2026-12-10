/** 화면에 필요한 로그인 사용자 정보 */
export interface AuthUser {
  uid: string;
  email: string;
  nickname: string;
}

export type AuthState =
  | { status: 'loading' }
  | { status: 'signedOut' }
  | { status: 'signedIn'; user: AuthUser };

/**
 * 로그인 기능이 지켜야 할 약속.
 * 지금은 이 PC 브라우저에 저장하는 LocalAuthService를 쓰고,
 * 나중에 Firebase로 바꿀 때는 같은 약속을 지키는 구현만 새로 만들면 화면 코드는 그대로 둘 수 있습니다.
 */
export interface AuthService {
  getState(): AuthState;
  /** 로그인 상태가 바뀔 때마다 알림을 받습니다. 반환값을 호출하면 구독을 끊습니다. */
  subscribe(listener: () => void): () => void;
  signUp(input: { email: string; password: string; nickname: string }): Promise<AuthUser>;
  signIn(input: { email: string; password: string }): Promise<AuthUser>;
  signOut(): Promise<void>;
}

/** 실패 이유. Firebase Authentication의 오류 코드와 같은 이름을 씀 (나중에 바꿔 끼우기 쉽게) */
export type AuthErrorCode =
  | 'auth/invalid-email'
  | 'auth/email-already-in-use'
  | 'auth/weak-password'
  | 'auth/invalid-credential'
  | 'auth/network-request-failed'
  | 'auth/too-many-requests'
  | 'auth/unknown';

export class AuthError extends Error {
  readonly code: AuthErrorCode;

  constructor(code: AuthErrorCode, message?: string) {
    super(message ?? code);
    this.name = 'AuthError';
    this.code = code;
  }
}
