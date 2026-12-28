import { useCallback, useEffect, useRef, useState } from "react";
import type { Device } from "@display-hub/core";
import { messageOf, useHub } from "@/app/hub";

export interface Target { host: string; port: number; label: string }

export type PairStep =
  | { name: "closed" }
  | { name: "starting" }
  | { name: "code"; deadline: number; error: string | null; busy: boolean }
  | { name: "failed"; message: string }
  | { name: "details"; device: Device }
  | { name: "done"; deviceName: string };

/**
 * The pairing conversation. It starts from a click, not an effect, so it runs once; answers that
 * arrive after the dialog was closed or restarted are dropped.
 */
export function usePairing() {
  const { api } = useHub();
  const [target, setTarget] = useState<Target | null>(null);
  const [step, setStep] = useState<PairStep>({ name: "closed" });
  const attempt = useRef(0);
  const pending = useRef(false); // the display is waiting for a code

  const cancel = useCallback(() => {
    if (!pending.current) return;
    pending.current = false;
    api.cancelPairing().catch(() => undefined);
  }, [api]);

  const start = useCallback(async (next: Target) => {
    const mine = ++attempt.current;
    setTarget(next);
    setStep({ name: "starting" });
    pending.current = true;
    try {
      const result = await api.startPairing({ host: next.host, port: next.port });
      if (mine !== attempt.current) {
        if (result.ok && !pending.current) api.cancelPairing().catch(() => undefined);
        return;
      }
      if (result.ok) setStep({ name: "code", deadline: Date.now() + result.expires * 1000, error: null, busy: false });
      else setStep({ name: "failed", message: result.message });
    } catch (error) {
      if (mine === attempt.current) setStep({ name: "failed", message: messageOf(error) });
    }
  }, [api]);

  const submit = useCallback(async (code: string) => {
    if (step.name !== "code" || step.busy) return;
    const mine = attempt.current;
    setStep({ ...step, busy: true, error: null });
    try {
      const result = await api.finishPairing(code);
      if (mine !== attempt.current) return;
      if (result.ok) {
        pending.current = false;
        setStep({ name: "details", device: result.device });
      } else if (result.retry) setStep({ ...step, busy: false, error: result.message });
      else setStep({ name: "failed", message: result.message });
    } catch (error) {
      if (mine === attempt.current) setStep({ name: "failed", message: messageOf(error) });
    }
  }, [api, step]);

  const close = useCallback(() => {
    attempt.current++;
    cancel();
    setStep({ name: "closed" });
  }, [cancel]);

  // Leaving the page with the dialog open also cancels.
  useEffect(() => cancel, [cancel]);

  return { target, step, start, submit, close, finish: (deviceName: string) => setStep({ name: "done", deviceName }) };
}
export type Pairing = ReturnType<typeof usePairing>;
