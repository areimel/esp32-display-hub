import type { PairStart } from "../api.ts";
import type { Platform } from "../ports.ts";
import { DeniedError, type DeniedReason, type DeviceLink } from "../protocol/link.ts";
import type { DeviceHello } from "../protocol/messages.ts";
import { openLink } from "./util.ts";

const MAX_CODES = 3; // the display ends the attempt at the third wrong one

export type CodeResult =
  | { ok: true; hello: DeviceHello; token: string; host: string; port: number }
  | { ok: false; message: string; retry: boolean };

interface Session { link: DeviceLink; host: string; port: number; wrong: number; busy: boolean }

const REFUSALS: Partial<Record<DeniedReason, string>> = {
  paired: "This display is paired with another app. Remove it there, or hold its buttons while it starts.",
  expired: "The code expired. Start pairing again.",
  code: "That code is not right.",
  busy: "Too many wrong codes. Wait 30 seconds, then start pairing again.",
};

const explain = (error: unknown): string => {
  if (error instanceof DeniedError) return REFUSALS[error.reason] ?? "The display refused to pair";
  return error instanceof Error ? error.message : "Pairing failed";
};

/** One pairing attempt at a time, over its own short-lived link. */
export class Pairing {
  private session: Session | null = null;
  private attempt = 0;

  constructor(private readonly platform: Pick<Platform, "connect">) {}

  async start({ host, port }: { host: string; port: number }): Promise<PairStart> {
    this.cancel();
    const attempt = this.attempt;
    let link: DeviceLink | null = null;
    try {
      link = await openLink(this.platform, host, port);
      await link.waitHello();
      const expires = await link.startPairing();
      if (attempt !== this.attempt) {
        link.close();
        return { ok: false, message: "Pairing was cancelled" };
      }
      this.session = { link, host, port, wrong: 0, busy: false };
      return { ok: true, expires };
    } catch (error) {
      link?.close();
      return { ok: false, message: explain(error) };
    }
  }

  async submit(code: string): Promise<CodeResult> {
    const session = this.session;
    if (!session || session.link.closed) return { ok: false, message: "Start pairing again", retry: false };
    if (!/^\d{6}$/.test(code)) return { ok: false, message: "The code is 6 digits", retry: true };
    if (session.busy) return { ok: false, message: "Still checking the code", retry: true };
    session.busy = true;
    const { link, host, port } = session;
    try {
      const token = await link.submitCode(code);
      if (this.session !== session) return { ok: false, message: "Pairing was cancelled", retry: false };
      const hello = link.hello!;
      this.cancel();
      return { ok: true, hello, token, host, port };
    } catch (error) {
      const retry = error instanceof DeniedError && error.reason === "code" && ++session.wrong < MAX_CODES;
      if (!retry && this.session === session) this.cancel();
      return { ok: false, message: explain(error), retry };
    } finally {
      session.busy = false;
    }
  }

  cancel(): void {
    this.attempt++;
    this.session?.link.close();
    this.session = null;
  }
}
