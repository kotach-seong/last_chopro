import { useState } from 'react';
import { favoriteErrorMessage, favoriteService } from './index';

interface FavoriteStarProps {
  roomId: string;
  label: string;
  active: boolean;
  /** 저장에 실패했을 때 이유를 받아 화면에 보여 줌 */
  onError: (message: string) => void;
}

/** 강의실 줄 오른쪽 별. 누르면 즐겨찾기에 넣고(노란 ★) 다시 누르면 뺌(☆) */
export function FavoriteStar({ roomId, label, active, onError }: FavoriteStarProps) {
  const [pending, setPending] = useState(false);

  async function handleClick() {
    if (pending) return;
    setPending(true);
    try {
      // 저장이 끝난 뒤에야 별 색이 바뀜 (실패하면 그대로)
      await favoriteService.toggle(roomId);
    } catch (error) {
      onError(favoriteErrorMessage(error));
    } finally {
      setPending(false);
    }
  }

  return (
    <button
      type="button"
      className={`favorite-star${active ? ' active' : ''}`}
      onClick={handleClick}
      disabled={pending}
      aria-pressed={active}
      aria-label={active ? `${label} 즐겨찾기 해제` : `${label} 즐겨찾기`}
      title={active ? '즐겨찾기 해제' : '즐겨찾기'}
    >
      {active ? '★' : '☆'}
    </button>
  );
}
