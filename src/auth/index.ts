import { useSyncExternalStore } from 'react';
import { getFirebaseApp } from '../firebase';
import { FirebaseAuthService, firebaseAuthApi } from './FirebaseAuthService';
import { LocalAuthService } from './LocalAuthService';
import type { AuthService, AuthState } from './types';

/**
 * 앱 전체가 함께 쓰는 로그인 서비스 하나.
 * `.env`에 Firebase 설정이 있으면 Firebase Authentication, 없으면 로컬 모드(이 브라우저에만 저장).
 * 두 구현 모두 같은 `AuthService` 약속을 지키므로 화면 코드는 어느 쪽인지 모름.
 */
function createAuthService(): AuthService {
  const app = getFirebaseApp();
  return app ? new FirebaseAuthService(firebaseAuthApi(app)) : new LocalAuthService(window.localStorage);
}

export const authService: AuthService = createAuthService();

/** 로그인 상태를 구독하는 React 훅. 상태가 바뀌면 이 훅을 쓰는 화면이 모두 다시 그려짐 */
export function useAuth(): AuthState {
  return useSyncExternalStore(authService.subscribe, authService.getState);
}

export type { AuthService, AuthState, AuthUser } from './types';
