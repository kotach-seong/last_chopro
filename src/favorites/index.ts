import { useSyncExternalStore } from 'react';
import { authService } from '../auth';
import { backend } from '../appBackend';
import { ROOM_BY_ID } from '../data/rooms';
import { FavoriteService } from './FavoriteService';

/** 앱 전체가 함께 쓰는 즐겨찾기 서비스. 저장 위치(Firestore / 로컬)는 `src/backend.ts`가 정함 */
export const favoriteService = new FavoriteService(backend.createFavoriteRepository(authService), authService, (roomId) => ROOM_BY_ID.has(roomId));

/** 로그인한 사용자의 즐겨찾기 강의실 id 목록. 바뀌면 화면이 다시 그려짐 */
export function useFavorites(): readonly string[] {
  return useSyncExternalStore(favoriteService.subscribe, favoriteService.list);
}

export { favoriteErrorMessage, MAX_FAVORITES } from './FavoriteService';
