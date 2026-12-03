import { describe, expect, it } from 'vitest';
import { authErrorMessage, hasErrors, validateSignIn, validateSignUp } from './validation';

const valid = { email: 'student@example.com', password: 'abc123', passwordConfirm: 'abc123', nickname: '전북이' };

describe('validateSignIn', () => {
  it('빈 칸이면 칸마다 이유를 알려 준다', () => {
    expect(validateSignIn({ email: '', password: '' })).toEqual({
      email: '이메일을 입력해 주세요.',
      password: '비밀번호를 입력해 주세요.',
    });
  });

  it('이메일 형식을 검사한다', () => {
    expect(validateSignIn({ email: 'student@', password: 'x' }).email).toBe('이메일 형식이 올바르지 않습니다.');
    expect(validateSignIn({ email: ' student@example.com ', password: 'x' })).toEqual({});
  });
});

describe('validateSignUp', () => {
  it('올바른 입력은 통과한다', () => {
    expect(hasErrors(validateSignUp(valid))).toBe(false);
  });

  it('비밀번호는 6자 이상이어야 한다', () => {
    expect(validateSignUp({ ...valid, password: 'abc12', passwordConfirm: 'abc12' }).password).toBe('비밀번호는 6자 이상이어야 합니다.');
  });

  it('비밀번호 확인이 다르면 거절한다', () => {
    expect(validateSignUp({ ...valid, passwordConfirm: 'abc124' }).passwordConfirm).toBe('비밀번호가 서로 다릅니다.');
  });

  it('닉네임은 앞뒤 공백을 빼고 2~12자', () => {
    expect(validateSignUp({ ...valid, nickname: '  ' }).nickname).toBe('닉네임을 입력해 주세요.');
    expect(validateSignUp({ ...valid, nickname: ' 가 ' }).nickname).toBe('닉네임은 2~12자로 입력해 주세요.');
    expect(validateSignUp({ ...valid, nickname: '가'.repeat(13) }).nickname).toBe('닉네임은 2~12자로 입력해 주세요.');
    expect(validateSignUp({ ...valid, nickname: '가'.repeat(12) }).nickname).toBeUndefined();
  });
});

describe('authErrorMessage', () => {
  it('오류 코드를 한국어 문구로 바꾼다', () => {
    expect(authErrorMessage('auth/invalid-credential')).toBe('이메일 또는 비밀번호가 맞지 않습니다.');
    expect(authErrorMessage('auth/email-already-in-use')).toBe('이미 가입된 이메일입니다. 로그인해 주세요.');
  });

  it('모르는 코드는 일반 안내 문구', () => {
    expect(authErrorMessage('auth/something-new')).toBe('알 수 없는 오류가 났습니다. 다시 시도해 주세요.');
  });
});
