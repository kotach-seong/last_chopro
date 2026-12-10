import { useEffect, useRef, useState, type FormEvent } from 'react';
import { authService, isLocalMode } from './index';
import { AuthError } from './types';
import {
  authErrorMessage,
  hasErrors,
  NICKNAME_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  validateSignIn,
  validateSignUp,
  type FieldErrors,
  type SignUpInput,
} from './validation';

type Mode = 'signIn' | 'signUp';

interface AuthDialogProps {
  initialMode?: Mode;
  onClose: () => void;
}

const EMPTY: SignUpInput = { email: '', password: '', passwordConfirm: '', nickname: '' };

/** 로그인·회원가입 창 */
export function AuthDialog({ initialMode = 'signIn', onClose }: AuthDialogProps) {
  const [mode, setMode] = useState<Mode>(initialMode);
  const [values, setValues] = useState<SignUpInput>(EMPTY);
  const [errors, setErrors] = useState<FieldErrors<SignUpInput>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const firstInput = useRef<HTMLInputElement>(null);

  useEffect(() => firstInput.current?.focus(), [mode]);

  // Esc로 닫기 (처리 중에는 닫지 않음)
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !pending) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, pending]);

  function switchMode(next: Mode) {
    setMode(next);
    setErrors({});
    setServerError(null);
    setValues((v) => ({ ...v, password: '', passwordConfirm: '' }));
  }

  function update(field: keyof SignUpInput, value: string) {
    setValues((v) => ({ ...v, [field]: value }));
    setErrors((e) => ({ ...e, [field]: undefined })); // 고치기 시작하면 그 칸의 오류는 지움
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    setServerError(null);

    const fieldErrors = mode === 'signIn' ? validateSignIn(values) : validateSignUp(values);
    setErrors(fieldErrors);
    if (hasErrors(fieldErrors)) return;

    setPending(true);
    try {
      if (mode === 'signIn') await authService.signIn(values);
      else await authService.signUp(values);
      onClose(); // 성공했을 때만 닫음
    } catch (error) {
      // 실패하면 창을 그대로 두고 이유를 보여 줌
      setServerError(authErrorMessage(error instanceof AuthError ? error.code : 'auth/unknown'));
    } finally {
      setPending(false);
    }
  }

  const field = (name: keyof SignUpInput, label: string, type: string, extra: Record<string, unknown> = {}) => (
    <label className="form-field">
      <span>{label}</span>
      <input
        ref={name === 'email' ? firstInput : undefined}
        type={type}
        name={name}
        value={values[name]}
        onChange={(e) => update(name, e.target.value)}
        aria-invalid={Boolean(errors[name])}
        aria-describedby={errors[name] ? `${name}-error` : undefined}
        disabled={pending}
        {...extra}
      />
      {errors[name] && (
        <small id={`${name}-error`} className="field-error">
          {errors[name]}
        </small>
      )}
    </label>
  );

  return (
    <div className="dialog-backdrop" onMouseDown={(e) => e.target === e.currentTarget && !pending && onClose()}>
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="auth-dialog-title">
        <header className="dialog-header">
          <h2 id="auth-dialog-title">{mode === 'signIn' ? '로그인' : '회원가입'}</h2>
          <button type="button" className="close-button" onClick={onClose} disabled={pending} aria-label="닫기">
            ×
          </button>
        </header>

        <div className="tabs" role="tablist">
          <button type="button" role="tab" aria-selected={mode === 'signIn'} onClick={() => switchMode('signIn')} disabled={pending}>
            로그인
          </button>
          <button type="button" role="tab" aria-selected={mode === 'signUp'} onClick={() => switchMode('signUp')} disabled={pending}>
            회원가입
          </button>
        </div>

        {/* noValidate: 브라우저 기본 검사 대신 직접 만든 한국어 안내를 보여 줌 */}
        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          {field('email', '이메일', 'email', { autoComplete: 'email' })}
          {field('password', '비밀번호', 'password', {
            autoComplete: mode === 'signIn' ? 'current-password' : 'new-password',
            placeholder: mode === 'signUp' ? `${PASSWORD_MIN_LENGTH}자 이상` : undefined,
          })}
          {mode === 'signUp' && (
            <>
              {field('passwordConfirm', '비밀번호 확인', 'password', { autoComplete: 'new-password' })}
              {field('nickname', '닉네임', 'text', { maxLength: NICKNAME_MAX_LENGTH + 5, placeholder: `2~${NICKNAME_MAX_LENGTH}자` })}
            </>
          )}

          {serverError && (
            <p className="form-error" role="alert">
              {serverError}
            </p>
          )}

          <button type="submit" className="primary-button" disabled={pending}>
            {pending ? '처리 중…' : mode === 'signIn' ? '로그인' : '가입하기'}
          </button>
        </form>

        {isLocalMode && <p className="dialog-note">로컬 모드: 계정은 이 PC의 브라우저에만 저장됩니다.</p>}
      </div>
    </div>
  );
}
