import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { HubApi, HubState } from "@display-hub/core";
import { toast } from "sonner";

interface Hub { api: HubApi; state: HubState }
const HubContext = createContext<Hub | null>(null);

export const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : typeof error === "string" ? error : "Something went wrong";

/** Loads the hub state and keeps it current. Children render only once there is a state. */
export function HubProvider({ api, children }: { api: HubApi; children: ReactNode }) {
  const [state, setState] = useState<HubState | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    let pushed = false;
    setFailure(null);
    const stop = api.subscribe((next) => {
      pushed = true;
      if (live) setState(next);
    });
    api.getState().then(
      (first) => { if (live && !pushed) setState(first); },
      (error: unknown) => { if (live) setFailure(messageOf(error)); },
    );
    return () => { live = false; stop(); };
  }, [api, attempt]);

  const hub = useMemo(() => (state ? { api, state } : null), [api, state]);
  if (hub) return <HubContext value={hub}>{children}</HubContext>;
  return (
    <div role="status" className="flex h-dvh flex-col items-center justify-center gap-3 p-6 text-center text-muted-foreground">
      <p className="font-display text-2xl text-foreground">{failure ? "Display Hub could not start" : "Starting Display Hub"}</p>
      {failure && (
        <>
          <p>{failure}</p>
          <button type="button" className="text-primary underline underline-offset-4" onClick={() => setAttempt((n) => n + 1)}>Try again</button>
        </>
      )}
    </div>
  );
}

export function useHub(): Hub {
  const hub = useContext(HubContext);
  if (!hub) throw new Error("useHub needs a HubProvider above it");
  return hub;
}

/** Runs a hub call, toasting its error (or `success`). Resolves to whether it worked. */
export function useAction(): (fn: () => Promise<unknown>, success?: string) => Promise<boolean> {
  return useCallback(async (fn, success) => {
    try {
      await fn();
      if (success) toast.success(success);
      return true;
    } catch (error) {
      toast.error(messageOf(error));
      return false;
    }
  }, []);
}
