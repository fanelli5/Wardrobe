import { useEffect, useState } from 'react';
import { localDate } from '../db/db';

/** The local date, refreshed when the app comes back to the foreground and every minute. */
export function useToday(): string {
  const [d, setD] = useState(localDate);
  useEffect(() => {
    const check = () => setD(localDate());
    document.addEventListener('visibilitychange', check);
    window.addEventListener('focus', check);
    const t = setInterval(check, 60_000);
    return () => { document.removeEventListener('visibilitychange', check); window.removeEventListener('focus', check); clearInterval(t); };
  }, []);
  return d;
}
