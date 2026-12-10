/** 앱 전체가 쓰는 공장 하나 (브라우저에서만 만듦. 테스트는 backend.ts의 클래스를 직접 씀) */
import { chooseBackend, type Backend } from './backend';
import { getFirebaseApp } from './firebase';

export const backend: Backend = chooseBackend(getFirebaseApp(), window.localStorage);
