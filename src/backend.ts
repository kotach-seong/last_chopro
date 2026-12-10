/**
 * [Abstract Factory] 로그인·즐겨찾기·사용 등록 저장소를 "한 계열"로 만들어 주는 곳
 *
 * 문제: 로그인은 Firebase인데 즐겨찾기는 브라우저 저장소에 있으면, 다른 PC에서 같은 계정으로
 *       들어갔을 때 데이터가 사라진 것처럼 보이고 Security Rules의 보호도 받지 못함.
 *       각 index.ts가 저장소를 따로 고르면 이런 섞임이 생길 수 있음.
 * 해결: 계열마다 공장(Backend)을 하나 두고, 앱은 시작할 때 공장 하나만 고름.
 *       - FirebaseBackend → FirebaseAuthService + Firestore 저장소들
 *       - LocalBackend    → LocalAuthService + localStorage 저장소들 (Firebase 설정이 없을 때, CI)
 *       화면·서비스는 AuthService / FavoriteRepository / ReservationRepository 약속만 앎.
 */
import type { FirebaseApp } from 'firebase/app';
import { FirebaseAuthService, firebaseAuthApi } from './auth/FirebaseAuthService';
import { LocalAuthService, type KeyValueStorage } from './auth/LocalAuthService';
import type { AuthService } from './auth/types';
import { LocalFavoriteRepository, type FavoriteRepository } from './favorites/FavoriteRepository';
import { FirestoreFavoriteRepository } from './favorites/FirestoreFavoriteRepository';
import { getDb } from './firebase';
import { FirestoreReservationRepository } from './reservations/FirestoreReservationRepository';
import { LocalReservationRepository, type ReservationRepository } from './reservations/ReservationRepository';

export interface Backend {
  readonly kind: 'firebase' | 'local';
  createAuthService(): AuthService;
  createFavoriteRepository(auth: AuthService): FavoriteRepository;
  createReservationRepository(auth: AuthService): ReservationRepository;
}

export class FirebaseBackend implements Backend {
  readonly kind = 'firebase';
  private readonly app: FirebaseApp;

  constructor(app: FirebaseApp) {
    this.app = app;
  }

  createAuthService(): AuthService {
    return new FirebaseAuthService(firebaseAuthApi(this.app));
  }

  createFavoriteRepository(auth: AuthService): FavoriteRepository {
    return new FirestoreFavoriteRepository(getDb(this.app), auth);
  }

  createReservationRepository(auth: AuthService): ReservationRepository {
    return new FirestoreReservationRepository(getDb(this.app), auth);
  }
}

export class LocalBackend implements Backend {
  readonly kind = 'local';
  private readonly storage: KeyValueStorage;

  constructor(storage: KeyValueStorage) {
    this.storage = storage;
  }

  createAuthService(): AuthService {
    return new LocalAuthService(this.storage);
  }

  createFavoriteRepository(): FavoriteRepository {
    return new LocalFavoriteRepository(this.storage);
  }

  createReservationRepository(): ReservationRepository {
    return new LocalReservationRepository(this.storage);
  }
}

/** `.env`에 Firebase 설정이 있으면 Firebase 계열, 없으면 로컬 계열 */
export function chooseBackend(app: FirebaseApp | null, storage: KeyValueStorage): Backend {
  return app ? new FirebaseBackend(app) : new LocalBackend(storage);
}

