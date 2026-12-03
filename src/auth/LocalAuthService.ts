/**
 * 이 PC의 브라우저 저장소(localStorage)에만 저장하는 로그인 (로컬 모드)
 *
 * - Firebase 연결 전에 내 컴퓨터에서 실행·테스트하기 위한 구현
 * - 비밀번호는 그대로 저장하지 않고 salt를 붙인 SHA-256 해시만 저장
 * - [Observer] 로그인 상태가 바뀌면 subscribe한 화면들에 알림 (React는 useSyncExternalStore로 구독)
 *
 * 한계: 다른 PC·다른 브라우저와 계정이 공유되지 않고, 브라우저 데이터를 지우면 계정도 사라짐
 */
import { AuthError, type AuthService, type AuthState, type AuthUser } from './types';
import { PASSWORD_MIN_LENGTH } from './validation';

/** localStorage와 같은 모양. 테스트에서는 메모리 저장소를 넣음 */
export type KeyValueStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

interface StoredAccount {
  uid: string;
  email: string;
  nickname: string;
  salt: string;
  passwordHash: string;
  createdAt: string;
}

const ACCOUNTS_KEY = 'jbnu-classroom.accounts';
const SESSION_KEY = 'jbnu-classroom.session';

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const normalizeEmail = (email: string) => email.trim().toLowerCase();
const toUser = ({ uid, email, nickname }: StoredAccount): AuthUser => ({ uid, email, nickname });

export class LocalAuthService implements AuthService {
  private readonly storage: KeyValueStorage;
  private readonly listeners = new Set<() => void>();
  private state: AuthState;

  constructor(storage: KeyValueStorage) {
    this.storage = storage;
    this.state = this.readSession();
  }

  getState = (): AuthState => this.state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  async signUp({ email, password, nickname }: { email: string; password: string; nickname: string }): Promise<AuthUser> {
    const normalized = normalizeEmail(email);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) throw new AuthError('auth/invalid-email');
    if (password.length < PASSWORD_MIN_LENGTH) throw new AuthError('auth/weak-password');

    const accounts = this.readAccounts();
    if (accounts.some((a) => a.email === normalized)) throw new AuthError('auth/email-already-in-use');

    const salt = crypto.randomUUID();
    const account: StoredAccount = {
      uid: crypto.randomUUID(),
      email: normalized,
      nickname: nickname.trim(),
      salt,
      passwordHash: await sha256(salt + password),
      createdAt: new Date().toISOString(),
    };
    this.writeAccounts([...accounts, account]);
    return this.startSession(account);
  }

  async signIn({ email, password }: { email: string; password: string }): Promise<AuthUser> {
    const account = this.readAccounts().find((a) => a.email === normalizeEmail(email));
    // 이메일이 없는지 비밀번호가 틀렸는지 구분하지 않음 (가입 여부를 알려 주지 않기 위해)
    if (!account || (await sha256(account.salt + password)) !== account.passwordHash) {
      throw new AuthError('auth/invalid-credential');
    }
    return this.startSession(account);
  }

  async signOut(): Promise<void> {
    this.write(() => this.storage.removeItem(SESSION_KEY));
    this.setState({ status: 'signedOut' });
  }

  private startSession(account: StoredAccount): AuthUser {
    this.write(() => this.storage.setItem(SESSION_KEY, account.uid));
    const user = toUser(account);
    this.setState({ status: 'signedIn', user });
    return user;
  }

  /** 새로고침해도 로그인 유지: 저장해 둔 세션을 다시 읽음 */
  private readSession(): AuthState {
    const uid = this.storage.getItem(SESSION_KEY);
    const account = uid ? this.readAccounts().find((a) => a.uid === uid) : undefined;
    return account ? { status: 'signedIn', user: toUser(account) } : { status: 'signedOut' };
  }

  private readAccounts(): StoredAccount[] {
    try {
      const parsed: unknown = JSON.parse(this.storage.getItem(ACCOUNTS_KEY) ?? '[]');
      return Array.isArray(parsed) ? (parsed as StoredAccount[]) : [];
    } catch {
      return []; // 저장된 값이 깨졌으면 계정이 없는 것으로 봄
    }
  }

  private writeAccounts(accounts: StoredAccount[]): void {
    this.write(() => this.storage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts)));
  }

  /** 저장 공간이 꽉 찼거나 막혀 있으면 성공처럼 넘어가지 않고 오류로 알림 */
  private write(action: () => void): void {
    try {
      action();
    } catch (error) {
      throw new AuthError('auth/network-request-failed', error instanceof Error ? error.message : undefined);
    }
  }

  private setState(next: AuthState): void {
    this.state = next;
    for (const listener of this.listeners) listener();
  }
}
