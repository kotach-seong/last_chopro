/**
 * [Repository] 사용 등록 저장소
 *
 * 지우는 메서드가 없습니다. 취소도 update로 cancelledAt을 채워 보관합니다 (soft delete).
 * 지금은 localStorage, 나중에 Firestore 구현으로 바꿔 끼웁니다.
 * 사용 등록은 다른 사람에게도 "사용 중"으로 보여야 하므로 목록은 모두 읽을 수 있고,
 * 쓰기는 서비스(나중에는 Security Rules)가 본인 것만 허용합니다.
 */
import type { KeyValueStorage } from '../auth/LocalAuthService';
import type { Reservation } from './types';

export interface ReservationRepository {
  /** 모든 사용 등록 (취소된 것 포함). 바뀌기 전까지 같은 배열을 돌려줌 */
  listAll(): readonly Reservation[];
  create(reservation: Reservation): Promise<void>;
  update(reservation: Reservation): Promise<void>;
  subscribe(listener: () => void): () => void;
}

const KEY = 'jbnu-classroom.reservations';

export class LocalReservationRepository implements ReservationRepository {
  private readonly storage: KeyValueStorage;
  private readonly listeners = new Set<() => void>();
  private cache: readonly Reservation[] | null = null;

  constructor(storage: KeyValueStorage) {
    this.storage = storage;
  }

  listAll = (): readonly Reservation[] => {
    if (!this.cache) this.cache = this.read();
    return this.cache;
  };

  async create(reservation: Reservation): Promise<void> {
    const all = this.read();
    if (all.some((r) => r.id === reservation.id)) throw new Error('duplicate id');
    this.write([...all, reservation]);
  }

  async update(reservation: Reservation): Promise<void> {
    const all = this.read();
    if (!all.some((r) => r.id === reservation.id)) throw new Error('not found');
    this.write(all.map((r) => (r.id === reservation.id ? reservation : r)));
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  private read(): Reservation[] {
    try {
      const parsed: unknown = JSON.parse(this.storage.getItem(KEY) ?? '[]');
      return Array.isArray(parsed) ? (parsed as Reservation[]) : [];
    } catch {
      return [];
    }
  }

  /** 저장에 실패하면 예외가 그대로 올라가서, 화면이 성공처럼 표시하지 않음 */
  private write(all: Reservation[]): void {
    this.storage.setItem(KEY, JSON.stringify(all));
    this.cache = null;
    for (const listener of this.listeners) listener();
  }
}
