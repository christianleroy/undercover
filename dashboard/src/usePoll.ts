import { useCallback, useEffect, useState } from "react";

interface Polled<T> {
  data?: T;
  error?: string;
}

/**
 * Load data now, then again every so many milliseconds. `every` sees the
 * latest data and returns the interval, or null to stop polling.
 */
export function usePoll<T>(
  load: () => Promise<T>,
  every: (latest: T | undefined) => number | null,
): Polled<T> & { reload: () => void } {
  const [polled, setPolled] = useState<Polled<T>>({});
  const [version, setVersion] = useState(0);
  const everyMs = every(polled.data);

  useEffect(() => {
    let live = true;
    const tick = () => {
      load().then(
        (data) => {
          if (live) setPolled({ data });
        },
        (error: unknown) => {
          const message =
            error instanceof Error ? error.message : String(error);
          if (live) setPolled((last) => ({ ...last, error: message }));
        },
      );
    };
    tick();
    const timer = everyMs === null ? undefined : setInterval(tick, everyMs);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [load, everyMs, version]);

  const reload = useCallback(() => {
    setVersion((v) => v + 1);
  }, []);

  return { ...polled, reload };
}
