import type { RenderJob } from "@display-hub/core";

export const RENDER_TIMEOUT_MS = 10_000;

export interface Renderer {
  /** Hands a job to the drawing page, starting one if there is none. */
  send(id: number, job: RenderJob): void;
  /** Throws away a page that stopped answering; the next send starts another. */
  reset(): void;
}

export type RenderReply = { id: number; rgba: Uint8ClampedArray } | { id: number; error: string };

interface Pending {
  job: RenderJob;
  resolve(rgba: Uint8ClampedArray): void;
  reject(error: Error): void;
  timer: ReturnType<typeof setTimeout>;
  retried?: boolean;
}

/** Matches replies to jobs by id, so a late or stray reply can never become another screen's frame. */
export function createRenderQueue(renderer: Renderer, timeoutMs = RENDER_TIMEOUT_MS) {
  const pending = new Map<number, Pending>();
  let lastId = 0;

  const take = (id: number): Pending | undefined => {
    const entry = pending.get(id);
    if (!entry) return undefined;
    clearTimeout(entry.timer);
    pending.delete(id);
    return entry;
  };
  const failAll = (message: string): void => {
    for (const id of [...pending.keys()]) take(id)?.reject(new Error(message));
  };

  return {
    render(job: RenderJob): Promise<Uint8ClampedArray> {
      return new Promise((resolve, reject) => {
        const id = ++lastId;
        const timer = setTimeout(() => {
          take(id)?.reject(new Error("Drawing the picture took too long."));
          failAll("The drawing page was restarted.");
          renderer.reset();
        }, timeoutMs);
        pending.set(id, { job, resolve, reject, timer });
        renderer.send(id, job);
      });
    },
    reply(reply: RenderReply): void {
      const entry = take(reply.id);
      if (!entry) return;
      if ("error" in reply) entry.reject(new Error(reply.error));
      else if (reply.rgba.length !== entry.job.panel.w * entry.job.panel.h * 4) entry.reject(new Error("The drawn frame has the wrong size."));
      else entry.resolve(reply.rgba);
    },
    failAll,
    /**
     * The page died with jobs in hand. The engine only retries a failed drawing at the next
     * minute, so each goes to a fresh page once; a job that kills two pages fails.
     */
    retry(): void {
      for (const [id, entry] of [...pending]) {
        if (entry.retried) take(id)?.reject(new Error("The drawing page stopped."));
        else {
          entry.retried = true;
          renderer.send(id, entry.job);
        }
      }
    },
  };
}
