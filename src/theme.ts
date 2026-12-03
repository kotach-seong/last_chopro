/**
 * 낮·야간 모드. 이 브라우저에 기억해 두고, <html data-theme>을 바꿔 CSS 변수로 색을 바꿈.
 * 화면은 useTheme()으로 바뀐 모드를 알림받음 (로그인 상태 전파와 같은 Observer 방식)
 */
import { useSyncExternalStore } from 'react';

export type Theme = 'light' | 'dark';

const STORAGE_KEY = 'jbnu-classroom.theme';
const listeners = new Set<() => void>();

/** 저장된 값이 없으면 운영체제 설정(어두운 모드)을 따름 */
function readTheme(): Theme {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // 저장소를 못 쓰면 기본값
  }
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

let current: Theme = readTheme();

function apply(theme: Theme): void {
  if (typeof document !== 'undefined') document.documentElement.dataset.theme = theme;
}
apply(current);

export function getTheme(): Theme {
  return current;
}

export function setTheme(theme: Theme): void {
  if (theme === current) return;
  current = theme;
  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // 저장에 실패해도 이번 접속 동안은 바뀐 모드로 보임
  }
  apply(theme);
  listeners.forEach((listener) => listener());
}

export function toggleTheme(): void {
  setTheme(current === 'dark' ? 'light' : 'dark');
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, getTheme);
}
