import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

/** Ticks every second while the app is in the foreground. */
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | null = null;
    const start = () => {
      setNow(new Date());
      timer = timer ?? setInterval(() => setNow(new Date()), 1000);
    };
    const stop = () => {
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
    };
    start();
    const sub = AppState.addEventListener('change', s =>
      s === 'active' ? start() : stop(),
    );
    return () => {
      stop();
      sub.remove();
    };
  }, []);
  return now;
}
