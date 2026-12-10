/**
 * Firebase 앱 하나를 만들어 나눠 쓰는 곳.
 *
 * 설정값은 `.env`의 `VITE_FIREBASE_*`에서 읽음 (저장소에는 `.env.example`만 올림).
 * 값이 없으면 `null`을 돌려주고, 앱은 로컬 모드(이 브라우저에만 저장)로 실행됨.
 * 그래서 GitHub Actions처럼 `.env`가 없는 곳에서도 테스트·빌드가 그대로 돌아감.
 */
import { initializeApp, type FirebaseApp, type FirebaseOptions } from 'firebase/app';
import { initializeFirestore, type Firestore } from 'firebase/firestore';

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

let db: Firestore | undefined;

/** Firestore. Firebase 설정이 있을 때만 부름 */
export function getDb(app: FirebaseApp): Firestore {
  // undefined인 칸(예: 취소 전의 cancelledAt)은 저장하지 않고 건너뜀
  db ??= initializeFirestore(app, { ignoreUndefinedProperties: true });
  return db;
}

/**
 * Firestore 쓰기는 인터넷이 끊기면 끝나지 않고 기다림.
 * 화면이 "저장 중"에 멈추지 않도록 정한 시간 안에 끝나지 않으면 실패로 알림
 */
export function withTimeout<T>(promise: Promise<T>, ms = 10_000): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}
