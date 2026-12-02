import { useEffect, useState } from "react";

interface Polled<T> {
  data?: T;
  error?: string;
}

/** Load data now and again every `everyMs`, or just once when it's null. */
export function usePoll<T>(
  load: () => Promise<T>,
  everyMs: number | null,
): Polled<T> {
  const [polled, setPolled] = useState<Polled<T>>({});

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
  }, [load, everyMs]);

  return polled;
}
