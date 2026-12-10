import { describe, expect, it } from 'vitest';
import { readFirebaseConfig } from './firebase';

const full = {
  VITE_FIREBASE_API_KEY: 'key',
  VITE_FIREBASE_AUTH_DOMAIN: 'demo.firebaseapp.com',
  VITE_FIREBASE_PROJECT_ID: 'demo',
  VITE_FIREBASE_STORAGE_BUCKET: 'demo.firebasestorage.app',
  VITE_FIREBASE_MESSAGING_SENDER_ID: '123',
  VITE_FIREBASE_APP_ID: '1:123:web:abc',
};

describe('readFirebaseConfig', () => {
  it('설정값이 모두 있으면 Firebase 설정으로 바꿈', () => {
    expect(readFirebaseConfig(full)).toMatchObject({ apiKey: 'key', projectId: 'demo', appId: '1:123:web:abc' });
  });

  it('필수 값이 비어 있으면 null (로컬 모드)', () => {
    expect(readFirebaseConfig({})).toBeNull();
    expect(readFirebaseConfig({ ...full, VITE_FIREBASE_API_KEY: ' ' })).toBeNull();
    expect(readFirebaseConfig({ ...full, VITE_FIREBASE_PROJECT_ID: undefined })).toBeNull();
  });
});
