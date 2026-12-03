import { useSyncExternalStore } from 'react';
import { authService } from '../auth';
import { ROOM_BY_ID } from '../data/rooms';
import { LocalFavoriteRepository } from './FavoriteRepository';
import { FavoriteService } from './FavoriteService';

/** 앱 전체가 함께 쓰는 즐겨찾기 서비스. 지금은 로컬 모드(이 PC 브라우저 저장) */
export const favoriteService = new FavoriteService(new LocalFavoriteRepository(window.localStorage), authService, (roomId) => ROOM_BY_ID.has(roomId));

/** 로그인한 사용자의 즐겨찾기 강의실 id 목록. 바뀌면 화면이 다시 그려짐 */
export function useFavorites(): readonly string[] {
  return useSyncExternalStore(favoriteService.subscribe, favoriteService.list);
}

export { favoriteErrorMessage, MAX_FAVORITES } from './FavoriteService';
