import { useEffect, useState } from "react";

/** The current time, updated just after each multiple of `every` ms (a minute by default). */
export function useNow(every = 60_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      setNow(Date.now());
      timer = setTimeout(tick, every - (Date.now() % every) + 20);
    };
    tick();
    return () => clearTimeout(timer);
  }, [every]);
  return now;
}
