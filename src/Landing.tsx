/**
 * 첫 화면: 로그인하지 않은 사용자가 보는 화면 (로그인해야 지도 화면에 들어감)
 * 제목 글자가 위에서 하나씩 떨어지듯 내려오고, 이어서 설명·숫자·버튼이 차례로 나타남
 */
import { useEffect, useState, type CSSProperties } from 'react';
import { AuthDialog } from './auth/AuthDialog';
import { ROOM_BY_ID } from './data/rooms';
import { countEmptyRooms } from './timetable/roomStatus';
import { formatNow, useNow } from './useNow';

const TITLE = [
  { text: 'JBNU', className: 'landing-title-en' },
  { text: '빈강', className: 'landing-title-ko' },
];
const LETTER_DELAY = 90; // ms
const LETTER_COUNT = TITLE.reduce((n, w) => n + w.text.length, 0);
/** 배경 격자에서 불이 켜졌다 꺼지는 칸 (가운데 칸 기준 가로·세로 몇 칸 떨어졌는지) */
const LIT_CELLS: [number, number][] = [[-10, -4], [9, -6], [-13, 2], [11, 1], [-7, 6], [7, 5], [-4, -8], [14, -3]];

/** 0에서 target까지 숫자가 올라가는 효과 (움직임 줄이기 설정이면 바로 표시) */
function useCountUp(target: number, delayMs: number, durationMs = 900): number {
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setValue(target);
      return;
    }
    let frame = 0;
    const startAt = performance.now() + delayMs;
    const tick = (time: number) => {
      const t = Math.min(Math.max((time - startAt) / durationMs, 0), 1);
      setValue(Math.round(target * (1 - (1 - t) ** 3)));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, delayMs, durationMs]);
  return value;
}

export function Landing() {
  const now = useNow();
  const [dialog, setDialog] = useState<'signIn' | 'signUp' | null>(null);
  const { empty, total } = countEmptyRooms(Array.from(ROOM_BY_ID.values(), (e) => e.room), now);
  const shown = useCountUp(empty, LETTER_COUNT * LETTER_DELAY + 500);

  let index = 0;
  return (
    <div className="landing">
      <div className="landing-grid" aria-hidden="true">
        {LIT_CELLS.map(([x, y], i) => (
          <span key={i} className="landing-cell" style={{ '--x': x, '--y': y, animationDelay: `${1.6 + i * 0.75}s` } as CSSProperties} />
        ))}
      </div>
      <main className="landing-inner">
        <p className="landing-eyebrow reveal" style={{ animationDelay: '0ms' }}>
          전북대학교 전주캠퍼스 · 2026-2학기
        </p>

        <h1 className="landing-title" aria-label="JBNU 빈강">
          {TITLE.map((word) => (
            <span key={word.text} className={`landing-word ${word.className}`} aria-hidden="true">
              {[...word.text].map((char) => (
                <span key={index} className="drop" style={{ animationDelay: `${150 + index++ * LETTER_DELAY}ms` }}>
                  {char}
                </span>
              ))}
            </span>
          ))}
        </h1>

        <p className="landing-tagline reveal" style={{ animationDelay: `${LETTER_COUNT * LETTER_DELAY + 250}ms` }}>
          지금 비어 있는 강의실, 한눈에.
        </p>

        <div className="landing-stat reveal" style={{ animationDelay: `${LETTER_COUNT * LETTER_DELAY + 450}ms` }}>
          <span className="landing-stat-label">지금 비어 있는 강의실</span>
          <span className="landing-stat-number">
            <strong>{shown}</strong>
            <small> / {total}곳</small>
          </span>
          <span className="landing-stat-time">{formatNow(now)} · 수강편람 시간표 기준</span>
        </div>

        <div className="landing-actions reveal" style={{ animationDelay: `${LETTER_COUNT * LETTER_DELAY + 700}ms` }}>
          <button type="button" className="landing-login" onClick={() => setDialog('signIn')}>
            로그인하기
          </button>
          <button type="button" className="landing-signup" onClick={() => setDialog('signUp')}>
            처음이라면 <u>회원가입</u>
          </button>
        </div>
      </main>

      <footer className="landing-footer reveal" style={{ animationDelay: `${LETTER_COUNT * LETTER_DELAY + 900}ms` }}>
        비공식 학생 프로젝트 · 학교 공식 서비스가 아닙니다 · 지도 © OpenStreetMap 기여자
      </footer>

      {dialog && <AuthDialog initialMode={dialog} onClose={() => setDialog(null)} />}
    </div>
  );
}
