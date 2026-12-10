import { describe, expect, it } from 'vitest';
import type { FirebaseApp } from 'firebase/app';
import { chooseBackend, FirebaseBackend, LocalBackend } from './backend';
import { LocalAuthService } from './auth/LocalAuthService';
import { LocalFavoriteRepository } from './favorites/FavoriteRepository';
import { LocalReservationRepository } from './reservations/ReservationRepository';

const memory = () => {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  };
};

describe('chooseBackend (Abstract Factory)', () => {
  it('Firebase 설정이 없으면 로컬 계열 공장: 로그인·즐겨찾기·사용 등록이 모두 로컬 구현', () => {
    const backend = chooseBackend(null, memory());
    expect(backend).toBeInstanceOf(LocalBackend);
    const auth = backend.createAuthService();
    expect(auth).toBeInstanceOf(LocalAuthService);
    expect(backend.createFavoriteRepository(auth)).toBeInstanceOf(LocalFavoriteRepository);
    expect(backend.createReservationRepository(auth)).toBeInstanceOf(LocalReservationRepository);
  });

  it('Firebase 앱이 있으면 Firebase 계열 공장을 고름 (계열을 섞지 않음)', () => {
    const backend = chooseBackend({ name: 'fake' } as FirebaseApp, memory());
    expect(backend).toBeInstanceOf(FirebaseBackend);
    expect(backend.kind).toBe('firebase');
  });
});
