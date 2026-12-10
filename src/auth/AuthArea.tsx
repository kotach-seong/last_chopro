import { useEffect, useRef, useState } from 'react';
import { authService, useAuth } from './index';
import { AuthDialog } from './AuthDialog';

/** 닉네임 메뉴에 넣을 항목 (로그아웃은 항상 마지막에 붙음) */
export interface UserMenuItem {
  label: string;
  onSelect: () => void;
}

interface AuthAreaProps {
  menuItems?: readonly UserMenuItem[];
}

/** 헤더 오른쪽: 로그인 전에는 로그인 버튼, 로그인 후에는 닉네임 버튼(누르면 메뉴) */
export function AuthArea({ menuItems = [] }: AuthAreaProps) {
  const auth = useAuth();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);
  const areaRef = useRef<HTMLDivElement>(null);

  // 메뉴 바깥을 누르거나 Esc를 누르면 닫힘
  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!areaRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  if (auth.status === 'loading') return <div className="auth-area" aria-busy="true" />;

  if (auth.status === 'signedIn') {
    const { nickname, email } = auth.user;
    const select = (action: () => void) => {
      setMenuOpen(false);
      action();
    };
    return (
      <div className="auth-area" ref={areaRef}>
        <button
          type="button"
          className={`user-button${menuOpen ? ' open' : ''}`}
          aria-label={`${nickname} 메뉴`}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((open) => !open)}
        >
          <span className="user-avatar" aria-hidden="true">
            {nickname.slice(0, 1).toUpperCase()}
          </span>
          <span className="user-name">{nickname}</span>
          <span className="user-caret" aria-hidden="true">
            ▾
          </span>
        </button>

        {menuOpen && (
          <div className="user-menu" role="menu" aria-label="내 메뉴">
            <div className="user-menu-header">
              <strong>{nickname}님</strong>
              <small>{email}</small>
            </div>
            {menuItems.map((item) => (
              <button key={item.label} type="button" role="menuitem" onClick={() => select(item.onSelect)}>
                {item.label}
              </button>
            ))}
            <button
              type="button"
              role="menuitem"
              className="user-menu-signout"
              onClick={() =>
                select(() => {
                  setSignOutError(null);
                  authService.signOut().catch(() => setSignOutError('로그아웃하지 못했습니다. 다시 시도해 주세요.'));
                })
              }
            >
              로그아웃
            </button>
          </div>
        )}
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
