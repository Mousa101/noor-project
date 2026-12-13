import { useCallback, useEffect, useRef, useState } from 'react';

/** A short message that hides itself. */
export function useToast(ms = 2000) {
  const [toast, setToast] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clear = () => {
    if (timer.current) {
      clearTimeout(timer.current);
    }
  };
  useEffect(() => clear, []);
  const show = useCallback(
    (message: string) => {
      clear();
      setToast(message);
      timer.current = setTimeout(() => setToast(null), ms);
    },
    [ms],
  );
  return [toast, show] as const;
}
