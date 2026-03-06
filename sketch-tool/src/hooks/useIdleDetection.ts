import { useCallback, useRef } from "react";

const IDLE_TIMEOUT_MS = 1500;

export function useIdleDetection(onIdle: () => void) {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const reportActivity = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
    }
    timerRef.current = setTimeout(() => {
      onIdle();
      timerRef.current = null;
    }, IDLE_TIMEOUT_MS);
  }, [onIdle]);

  const cancel = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  return { reportActivity, cancel };
}
