import { useSyncExternalStore } from 'react';
import { LocalAuthService } from './LocalAuthService';
import type { AuthService, AuthState } from './types';

/**
 * 앱 전체가 함께 쓰는 로그인 서비스 하나.
 * 지금은 로컬 모드(이 PC 브라우저 저장). Firebase로 바꿀 때 이 줄만 바꾸면 됨.
 */
export const authService: AuthService = new LocalAuthService(window.localStorage);

/** 로그인 상태를 구독하는 React 훅. 상태가 바뀌면 이 훅을 쓰는 화면이 모두 다시 그려짐 */
export function useAuth(): AuthState {
  return useSyncExternalStore(authService.subscribe, authService.getState);
}

export type { AuthService, AuthState, AuthUser } from './types';
