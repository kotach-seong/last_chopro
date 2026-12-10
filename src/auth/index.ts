import { useSyncExternalStore } from 'react';
import { backend } from '../appBackend';
import type { AuthService, AuthState } from './types';

/**
 * 앱 전체가 함께 쓰는 로그인 서비스 하나.
 * 어느 구현(Firebase / 로컬 모드)인지는 `src/backend.ts`의 공장이 정함. 화면 코드는 모름.
 */
export const authService: AuthService = backend.createAuthService();

/** Firebase 없이 이 브라우저에만 저장하는 로컬 모드인지 (화면에 안내를 띄울 때) */
export const isLocalMode = backend.kind === 'local';

/** 로그인 상태를 구독하는 React 훅. 상태가 바뀌면 이 훅을 쓰는 화면이 모두 다시 그려짐 */
export function useAuth(): AuthState {
  return useSyncExternalStore(authService.subscribe, authService.getState);
}

export type { AuthService, AuthState, AuthUser } from './types';
