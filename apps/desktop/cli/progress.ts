import type { Progress } from "../electron/setup/types.ts";
import type { Context } from "./command.ts";

const STEPS: Record<Progress["step"], string> = {
  connecting: "Connecting", backup: "Backing up", erasing: "Erasing", writing: "Writing", restarting: "Restarting", wifi: "Joining WiFi",
};

/** On a terminal one line that is redrawn; elsewhere a line per step and per 10 percent. Silent with --json. */
function printer({ io, json }: Context) {
  let last = "";
  let open = false;
  return {
    show(event: unknown): void {
      if (json) return;
      const { step, done, total } = event as Progress;
      const percent = total ? Math.min(100, Math.floor((done / total) * 100)) : null;
      const line = percent === null ? STEPS[step] : `${STEPS[step]} ${percent}%`;
      const key = io.tty.stderr || percent === null ? line : `${step} ${Math.floor(percent / 10)}`;
      if (key === last) return;
      last = key;
      if (!io.tty.stderr) return io.err(line);
      io.write(`\r\u001b[K${line}`);
      open = true;
    },
    end(): void {
      if (open) io.write("\n");
      open = false;
    },
  };
}

export const STILL_RUNNING =
  "The job carries on in the app. To stop it: dhub firmware cancel (a board stopped while being written must be flashed again).";

/** A call that takes a while, with its progress on stderr. */
export async function runJob<T>(context: Context, method: "backup" | "flash" | "wifi", argument: unknown): Promise<T> {
  const progress = printer(context);
  const stopListening = context.io.onInterrupt(() => {
    progress.end();
    context.io.err(context.json ? JSON.stringify({ error: STILL_RUNNING }) : STILL_RUNNING);
  });
  try {
    return (await context.client.call(method, [argument], progress.show)) as T;
  } finally {
    stopListening();
    progress.end();
  }
}
