import { useEffect, useState } from 'react';

/** 1분마다 바뀌는 "지금" */
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

const DAY_NAMES = ['일', '월', '화', '수', '목', '금', '토'];

/** "목 14:35" */
export function formatNow(date: Date): string {
  return `${DAY_NAMES[date.getDay()]} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}
