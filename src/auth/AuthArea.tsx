import { useState } from 'react';
import { authService, useAuth } from './index';
import { AuthDialog } from './AuthDialog';

/** 헤더 오른쪽: 로그인 전에는 로그인 버튼, 로그인 후에는 닉네임과 로그아웃 버튼 */
export function AuthArea() {
  const auth = useAuth();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);

  if (auth.status === 'loading') return <div className="auth-area" aria-busy="true" />;

  if (auth.status === 'signedIn') {
    return (
      <div className="auth-area">
        <span className="auth-user">
          <strong>{auth.user.nickname}</strong>님
        </span>
        <button
          type="button"
          className="secondary-button"
          onClick={() => {
            setSignOutError(null);
            authService.signOut().catch(() => setSignOutError('로그아웃하지 못했습니다. 다시 시도해 주세요.'));
          }}
        >
          로그아웃
        </button>
        {signOutError && (
          <span className="field-error" role="alert">
            {signOutError}
          </span>
        )}
      </div>
    );
  }

  return (
    <div className="auth-area">
      <button type="button" className="primary-button" onClick={() => setDialogOpen(true)}>
        로그인
      </button>
      {dialogOpen && <AuthDialog onClose={() => setDialogOpen(false)} />}
    </div>
  );
}
