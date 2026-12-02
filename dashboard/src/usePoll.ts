import { useCallback, useEffect, useState } from "react";

interface Polled<T> {
  data?: T;
  error?: string;
}

/**
 * Load data now and again every `everyMs`, or just once when it's null.
 * A response that arrives after a newer one is dropped.
 */
export function usePoll<T>(
  load: () => Promise<T>,
  everyMs: number | null,
): Polled<T> & { reload: () => void } {
  const [polled, setPolled] = useState<Polled<T>>({});
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let live = true;
    let sent = 0;
    let shown = 0;
    const tick = () => {
      const request = ++sent;
      load().then(
        (data) => {
          if (live && request > shown) {
            shown = request;
            setPolled({ data });
          }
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
