/**
 * 겹치지 않는 id 만들기 (UUID v4 모양)
 *
 * `crypto.randomUUID()`는 https나 localhost("보안 컨텍스트")에서만 있어서,
 * JCloud처럼 http 주소로 배포하면 없음 → 사용 등록을 만들 때 앱이 멈춤.
 * `crypto.getRandomValues()`는 http에서도 있어서 이것으로 직접 만듦.
 */
type Bytes = Uint8Array<ArrayBuffer>;

export function randomId(random: (bytes: Bytes) => Bytes = (b) => crypto.getRandomValues(b)): string {
  const bytes = random(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40; // 버전 4
  bytes[8] = (bytes[8] & 0x3f) | 0x80; // RFC 4122 변형
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
