/**
 * [Repository] 즐겨찾기를 Firestore에 저장하는 구현
 *
 * 경로: `users/{uid}/favorites/{roomId}` = { roomId, addedAt }
 * - 문서 id가 강의실 id라서 같은 강의실을 두 번 넣어도 하나만 남음
 * - Security Rules: 본인(uid가 같은 사람)만 읽기·추가·삭제. 즐겨찾기는 개인 설정이라 실제로 지움
 * - 로그인한 동안 실시간 구독(LiveList)으로 목록을 들고 있어 list()는 바로 답함
 */
import { collection, deleteDoc, doc, onSnapshot, setDoc, type Firestore } from 'firebase/firestore';
import type { AuthService } from '../auth/types';
import { withTimeout } from '../firebase';
import { LiveList } from '../firestoreLive';
import type { FavoriteRepository } from './FavoriteRepository';

interface FavoriteDoc {
  roomId: string;
  addedAt: string;
}

/** Firestore 문서 → 강의실 id. 모양이 틀린 문서는 버림 */
export function parseFavorites(docs: readonly { id: string; data: Record<string, unknown> }[]): string[] {
  return docs
    .filter((d) => typeof d.data.roomId === 'string' && d.data.roomId === d.id)
    .sort((a, b) => String(a.data.addedAt ?? '').localeCompare(String(b.data.addedAt ?? '')))
    .map((d) => d.id);
}

export class FirestoreFavoriteRepository implements FavoriteRepository {
  private readonly db: Firestore;
  private readonly live: LiveList<string>;

  constructor(db: Firestore, auth: AuthService) {
    this.db = db;
    this.live = new LiveList<string>(auth, (user, onData, onError) =>
      onSnapshot(
        collection(db, 'users', user.uid, 'favorites'),
        (snap) => onData(parseFavorites(snap.docs.map((d) => ({ id: d.id, data: d.data() })))),
        onError,
      ),
    );
  }

  list(uid: string): readonly string[] {
    return this.live.get(uid);
  }

  async add(uid: string, roomId: string): Promise<void> {
    const data: FavoriteDoc = { roomId, addedAt: new Date().toISOString() };
    await withTimeout(setDoc(doc(this.db, 'users', uid, 'favorites', roomId), data));
  }

  async remove(uid: string, roomId: string): Promise<void> {
    await withTimeout(deleteDoc(doc(this.db, 'users', uid, 'favorites', roomId)));
  }

  subscribe = (listener: () => void): (() => void) => this.live.subscribe(listener);
}
