/**
 * Firebase 앱 하나를 만들어 나눠 쓰는 곳.
 *
 * 설정값은 `.env`의 `VITE_FIREBASE_*`에서 읽음 (저장소에는 `.env.example`만 올림).
 * 값이 없으면 `null`을 돌려주고, 앱은 로컬 모드(이 브라우저에만 저장)로 실행됨.
 * 그래서 GitHub Actions처럼 `.env`가 없는 곳에서도 테스트·빌드가 그대로 돌아감.
 */
import { initializeApp, type FirebaseApp, type FirebaseOptions } from 'firebase/app';

export function readFirebaseConfig(env: Record<string, string | undefined>): FirebaseOptions | null {
  const config = {
    apiKey: env.VITE_FIREBASE_API_KEY,
    authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: env.VITE_FIREBASE_PROJECT_ID,
    storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    appId: env.VITE_FIREBASE_APP_ID,
  };
  // 로그인에 꼭 필요한 값이 하나라도 비면 Firebase를 쓰지 않음
  const required = [config.apiKey, config.authDomain, config.projectId, config.appId];
  return required.every((value) => value && value.trim() !== '') ? config : null;
}

let app: FirebaseApp | null | undefined;

/** Firebase 앱. 설정이 없으면 null */
export function getFirebaseApp(): FirebaseApp | null {
  if (app === undefined) {
    const config = readFirebaseConfig(import.meta.env);
    app = config ? initializeApp(config) : null;
  }
  return app;
}
