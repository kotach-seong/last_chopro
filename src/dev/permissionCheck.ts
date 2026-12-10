/**
 * Security Rules 권한 점검 (검증 기록용, 앱 화면에서는 쓰지 않음 → 빌드 결과에 들어가지 않음)
 *
 * 개발 서버(`npm run dev`)를 연 브라우저 콘솔에서:
 *   const { runPermissionCheck } = await import('/src/dev/permissionCheck.ts');
 *   console.table(await runPermissionCheck());
 *
 * - 로그아웃 상태: 보호 데이터 읽기가 모두 거절되는지
 * - 로그인 상태(계정 B): 다른 사람(계정 A)의 사용 등록·즐겨찾기를 바꾸려 하면 거절되는지,
 *   허용된 동작(목록 읽기, 내 즐겨찾기 읽기)은 되는지, 서비스 규칙(취소된 등록 수정 금지)이 저장 단계에서 막히는지
 *
 * Firestore에 직접 요청하므로 화면의 버튼 숨김·서비스 검사를 거치지 않음 = Rules만으로 막히는지 확인
 */
import { getAuth } from 'firebase/auth';
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc, updateDoc } from 'firebase/firestore';
import { getDb, getFirebaseApp } from '../firebase';

type Expect = 'allow' | 'deny';
interface Row {
  check: string;
  expected: Expect;
  actual: string;
  pass: boolean;
}

async function attempt(check: string, expected: Expect, action: () => Promise<unknown>): Promise<Row> {
  try {
    await action();
    return { check, expected, actual: 'allowed', pass: expected === 'allow' };
  } catch (error) {
    const code = typeof error === 'object' && error && 'code' in error ? String(error.code) : String(error);
    return { check, expected, actual: code, pass: expected === 'deny' && code === 'permission-denied' };
  }
}

const tomorrow = () => {
  const d = new Date(Date.now() + 86_400_000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export async function runPermissionCheck(): Promise<Row[]> {
  const app = getFirebaseApp();
  if (!app) throw new Error('Firebase 설정(.env)이 없습니다');
  const db = getDb(app);
  const me = getAuth(app).currentUser;
  const rows: Row[] = [];

  if (!me) {
    rows.push(await attempt('비로그인: 사용 등록 목록 읽기', 'deny', () => getDocs(collection(db, 'reservations'))));
    rows.push(await attempt('비로그인: 아무 사용자의 즐겨찾기 읽기', 'deny', () => getDocs(collection(db, 'users', 'someone', 'favorites'))));
    rows.push(
      await attempt('비로그인: 사용 등록 만들기', 'deny', () =>
        setDoc(doc(db, 'reservations', 'anon-check'), { id: 'anon-check', ownerId: 'anon' }),
      ),
    );
    return rows;
  }

  const all = await getDocs(collection(db, 'reservations'));
  rows.push({ check: '로그인: 사용 등록 목록 읽기', expected: 'allow', actual: `allowed (${all.size}건)`, pass: true });
  rows.push(await attempt('로그인: 내 즐겨찾기 읽기', 'allow', () => getDocs(collection(db, 'users', me.uid, 'favorites'))));

  const others = all.docs.find((d) => d.data().ownerId !== me.uid && !d.data().cancelledAt);
  if (others) {
    const ref = others.ref;
    const ownerId = String(others.data().ownerId);
    rows.push(await attempt('다른 사람 사용 등록 제목 바꾸기', 'deny', () => updateDoc(ref, { title: '바꿔치기' })));
    rows.push(await attempt('다른 사람 사용 등록 취소하기', 'deny', () => updateDoc(ref, { cancelledAt: new Date().toISOString() })));
    rows.push(await attempt('다른 사람 사용 등록 지우기', 'deny', () => deleteDoc(ref)));
    rows.push(await attempt('다른 사람 즐겨찾기 읽기', 'deny', () => getDocs(collection(db, 'users', ownerId, 'favorites'))));
    rows.push(
      await attempt('다른 사람 즐겨찾기에 추가', 'deny', () =>
        setDoc(doc(db, 'users', ownerId, 'favorites', '간호대학 201'), { roomId: '간호대학 201', addedAt: new Date().toISOString() }),
      ),
    );
    const after = await getDoc(ref);
    rows.push({
      check: '거절 후 다른 사람 등록이 그대로인지',
      expected: 'allow',
      actual: after.data()?.title === others.data().title && !after.data()?.cancelledAt ? '그대로' : '바뀜!',
      pass: after.data()?.title === others.data().title && !after.data()?.cancelledAt,
    });
  } else {
    rows.push({ check: '다른 사람 사용 등록', expected: 'deny', actual: '점검할 다른 사람의 등록이 없음', pass: false });
  }

  const base = {
    ownerNickname: '권한 점검',
    roomId: '간호대학 201',
    kind: 'etc',
    title: '권한 점검용',
    date: tomorrow(),
    start: 30,
    end: 32,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  const fakeId = `check-${crypto.randomUUID()}`;
  rows.push(
    await attempt('남의 이름(ownerId)으로 사용 등록 만들기', 'deny', () =>
      setDoc(doc(db, 'reservations', fakeId), { ...base, id: fakeId, ownerId: others ? String(others.data().ownerId) : 'someone-else' }),
    ),
  );
  const longId = `check-${crypto.randomUUID()}`;
  rows.push(
    await attempt('4시간 넘는 사용 등록 만들기', 'deny', () =>
      setDoc(doc(db, 'reservations', longId), { ...base, id: longId, ownerId: me.uid, start: 0, end: 20 }),
    ),
  );

  // 내 등록을 만들어 취소한 뒤 다시 고쳐 봄 → 취소됨 상태는 저장 단계에서도 수정 불가
  const myId = `check-${crypto.randomUUID()}`;
  const myRef = doc(db, 'reservations', myId);
  rows.push(await attempt('내 이름으로 사용 등록 만들기', 'allow', () => setDoc(myRef, { ...base, id: myId, ownerId: me.uid })));
  rows.push(await attempt('내 사용 등록 취소하기', 'allow', () => updateDoc(myRef, { cancelledAt: new Date().toISOString() })));
  rows.push(await attempt('취소된 내 사용 등록 다시 고치기', 'deny', () => updateDoc(myRef, { title: '다시 살리기' })));
  rows.push(await attempt('내 사용 등록 지우기', 'deny', () => deleteDoc(myRef)));

  return rows;
}
