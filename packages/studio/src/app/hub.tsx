import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { HubApi, HubState } from "@display-hub/core";
import { toast } from "sonner";

interface Hub { api: HubApi; state: HubState }
const HubContext = createContext<Hub | null>(null);

export const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : typeof error === "string" ? error : "Something went wrong";

const LoadContext = createContext<{ failure: string | null; retry: () => void } | null>(null);

/** Loads the hub state and keeps it current. Children render at once, so the title bar works while this loads or fails. */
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
  const load = useMemo(() => ({ failure, retry: () => setAttempt((n) => n + 1) }), [failure]);
  return (
    <LoadContext value={load}>
      <HubContext value={hub}>{children}</HubContext>
    </LoadContext>
  );
}

/** Holds back what needs a state until there is one, and says why meanwhile. */
export function HubGate({ children }: { children: ReactNode }) {
  const hub = useContext(HubContext);
  const load = useContext(LoadContext);
  if (hub) return children;
  return (
    <div role="status" className="flex h-full flex-col items-center justify-center gap-3 overflow-y-auto p-6 text-center text-muted-foreground">
      <p className="font-display text-2xl text-foreground">{load?.failure ? "Display Hub could not start" : "Starting Display Hub"}</p>
      {load?.failure && (
        <>
          <p>{load.failure}</p>
          <button type="button" className="text-primary underline underline-offset-4" onClick={load.retry}>Try again</button>
        </>
      )}
    </div>
  );
}

export function useHub(): Hub {
  const hub = useContext(HubContext);
  if (!hub) throw new Error("useHub needs a HubProvider with a loaded state above it");
  return hub;
}

/** For what is on screen before the hub has loaded: null until then. */
export const useHubState = (): HubState | null => useContext(HubContext)?.state ?? null;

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
