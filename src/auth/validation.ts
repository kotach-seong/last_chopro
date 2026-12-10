/**
 * 로그인·회원가입 입력 검사와 오류 안내 문구
 * 저장소에 보내기 전에 화면에서 먼저 걸러, 이유를 칸 바로 아래에 보여 줍니다.
 */
import type { AuthErrorCode } from './types';

export const PASSWORD_MIN_LENGTH = 6; // Firebase Authentication의 최소 길이와 같음
export const NICKNAME_MIN_LENGTH = 2;
export const NICKNAME_MAX_LENGTH = 12;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface SignInInput {
  email: string;
  password: string;
}

export interface SignUpInput extends SignInInput {
  passwordConfirm: string;
  nickname: string;
}

/** 칸 이름 → 오류 문구. 비어 있으면 통과 */
export type FieldErrors<T> = Partial<Record<keyof T, string>>;

function checkEmail(email: string): string | undefined {
  if (!email.trim()) return '이메일을 입력해 주세요.';
  if (!EMAIL_PATTERN.test(email.trim())) return '이메일 형식이 올바르지 않습니다.';
  return undefined;
}

export function validateSignIn(input: SignInInput): FieldErrors<SignInInput> {
  const errors: FieldErrors<SignInInput> = {};
  const email = checkEmail(input.email);
  if (email) errors.email = email;
  if (!input.password) errors.password = '비밀번호를 입력해 주세요.';
  return errors;
}

export function validateSignUp(input: SignUpInput): FieldErrors<SignUpInput> {
  const errors: FieldErrors<SignUpInput> = {};
  const email = checkEmail(input.email);
  if (email) errors.email = email;

  if (!input.password) errors.password = '비밀번호를 입력해 주세요.';
  else if (input.password.length < PASSWORD_MIN_LENGTH) errors.password = `비밀번호는 ${PASSWORD_MIN_LENGTH}자 이상이어야 합니다.`;

  if (!input.passwordConfirm) errors.passwordConfirm = '비밀번호를 한 번 더 입력해 주세요.';
  else if (input.passwordConfirm !== input.password) errors.passwordConfirm = '비밀번호가 서로 다릅니다.';

  const nickname = input.nickname.trim();
  if (!nickname) errors.nickname = '닉네임을 입력해 주세요.';
  else if (nickname.length < NICKNAME_MIN_LENGTH || nickname.length > NICKNAME_MAX_LENGTH) {
    errors.nickname = `닉네임은 ${NICKNAME_MIN_LENGTH}~${NICKNAME_MAX_LENGTH}자로 입력해 주세요.`;
  }
  return errors;
}

export function hasErrors<T>(errors: FieldErrors<T>): boolean {
  return Object.values(errors).some(Boolean);
}

const MESSAGES: Record<AuthErrorCode, string> = {
  'auth/invalid-email': '이메일 형식이 올바르지 않습니다.',
  'auth/email-already-in-use': '이미 가입된 이메일입니다. 로그인해 주세요.',
  'auth/weak-password': `비밀번호는 ${PASSWORD_MIN_LENGTH}자 이상이어야 합니다.`,
  'auth/invalid-credential': '이메일 또는 비밀번호가 맞지 않습니다.',
  'auth/network-request-failed': '서버나 저장소에 연결하지 못했습니다. 인터넷 연결을 확인하고 다시 시도해 주세요.',
  'auth/too-many-requests': '시도가 너무 많아 잠시 막혔습니다. 잠시 후 다시 시도해 주세요.',
  'auth/unknown': '알 수 없는 오류가 났습니다. 다시 시도해 주세요.',
};

/** 오류 코드 → 화면에 보여 줄 한국어 문구 */
export function authErrorMessage(code: string): string {
  return MESSAGES[code as AuthErrorCode] ?? MESSAGES['auth/unknown'];
}
