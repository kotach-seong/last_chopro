/**
 * [Repository] 사용 등록을 Firestore에 저장하는 구현
 *
 * 경로: `reservations/{id}` = Reservation (문서 id = 등록 id)
 * - 지우는 메서드가 없음. 취소는 cancelledAt을 채워 보관 (soft delete). Rules도 delete를 막음
 * - Security Rules: 로그인한 사용자는 모두 읽기(다른 사람에게 "사용 중"으로 보여야 하므로),
 *   만들기·고치기는 ownerId가 본인인 경우만, 취소된 등록은 고칠 수 없음
 * - 로그인한 동안 실시간 구독(LiveList)으로 목록을 들고 있어, 겹침 검사(Chain)가 최신 목록으로 동작
 */
import { collection, doc, onSnapshot, setDoc, type Firestore } from 'firebase/firestore';
import type { AuthService } from '../auth/types';
import { withTimeout } from '../firebase';
import { LiveList } from '../firestoreLive';
import type { ReservationRepository } from './ReservationRepository';
import { RESERVATION_KINDS, type Reservation } from './types';

const isString = (v: unknown): v is string => typeof v === 'string';
const isSlot = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 32;

/** Firestore 문서 → Reservation. 모양이 틀린 문서는 null (화면·검사에 섞지 않음) */
export function parseReservation(id: string, data: Record<string, unknown>): Reservation | null {
  const { ownerId, ownerNickname, roomId, kind, title, date, start, end, createdAt, updatedAt, cancelledAt } = data;
  if (![ownerId, ownerNickname, roomId, title, date, createdAt, updatedAt].every(isString)) return null;
  if (!isString(kind) || !(kind in RESERVATION_KINDS)) return null;
  if (!isSlot(start) || !isSlot(end) || start >= end) return null;
  if (cancelledAt !== undefined && !isString(cancelledAt)) return null;
  return {
    id,
    ownerId: ownerId as string,
    ownerNickname: ownerNickname as string,
    roomId: roomId as string,
    kind: kind as Reservation['kind'],
    title: title as string,
    date: date as string,
    start,
    end,
    createdAt: createdAt as string,
    updatedAt: updatedAt as string,
    ...(cancelledAt ? { cancelledAt } : {}),
  };
}

export class FirestoreReservationRepository implements ReservationRepository {
  private readonly db: Firestore;
  private readonly live: LiveList<Reservation>;

  constructor(db: Firestore, auth: AuthService) {
    this.db = db;
    this.live = new LiveList<Reservation>(auth, (_user, onData, onError) =>
      onSnapshot(
        collection(db, 'reservations'),
        (snap) => onData(snap.docs.map((d) => parseReservation(d.id, d.data())).filter((r): r is Reservation => r !== null)),
        onError,
      ),
    );
  }

  listAll = (): readonly Reservation[] => this.live.get();

  async create(reservation: Reservation): Promise<void> {
    await withTimeout(setDoc(doc(this.db, 'reservations', reservation.id), reservation));
  }

  async update(reservation: Reservation): Promise<void> {
    await withTimeout(setDoc(doc(this.db, 'reservations', reservation.id), reservation));
  }

  subscribe = (listener: () => void): (() => void) => this.live.subscribe(listener);
}
