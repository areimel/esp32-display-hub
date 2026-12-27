import { join } from "node:path";
import type { Setup } from "../electron/setup/index.ts";
import { createBoardSetup, type SetupPage } from "../electron/setup/service.ts";
import type { PageJob, PortRef, Progress } from "../electron/setup/types.ts";

const MB = 1024 * 1024;

/** The app's real board setup, with the page that would open a port, the firmware and the keyring faked. */
export function createFakeSetup(dir: string) {
  const fake = {
    jobs: [] as { port: PortRef; job: PageJob }[],
    secrets: {} as Record<string, string>,
    encrypted: true,
    cancelled: 0,
    /** Where the firmware takes a WiFi network; null when it cannot. */
    handover: 0x200000 as number | null,
    /** A job of this type fails with this message. */
    fail: {} as Partial<Record<PageJob["type"], string>>,
    /** Held until called, to look at a job while it runs. */
    gate: null as Promise<void> | null,
  };
  const listeners = new Set<(progress: Progress | null) => void>();
  const page: SetupPage = {
    ports: async () => [{ name: "ttyFAKE0", id: "1:2:3", label: "Fake USB" }],
    async run(port, job, tell) {
      fake.jobs.push({ port, job });
      if (job.type === "backup" || (job.type === "flash" && job.backup)) await tell({ type: "backup", mac: "aa:bb:cc:dd:ee:ff", data: new Uint8Array([1, 2, 3]) });
      const step = job.type === "wifi" || job.type === "joined" ? "wifi" : job.type === "backup" ? "backup" : "writing";
      for (const done of [0, 1, 5, 25, 100]) await tell({ type: "progress", progress: { step, done: (done * MB) / 100, total: MB } });
      await fake.gate;
      const failure = fake.fail[job.type];
      if (failure) throw new Error(failure);
      return job.type === "wifi" ? { name: job.ssid, url: "http://board.local" } : null;
    },
    stop: () => void fake.cancelled++,
  };
  const service = createBoardSetup({
    dir: join(dir, "backups"),
    page,
    firmware: {
      boards: async () => [{ id: "stick", label: "Stick", chip: "ESP32-S3", version: "v1" }],
      load: async () => ({ chip: "ESP32-S3", label: "Stick", version: "v1", needs: 4 * MB, parts: [], handover: fake.handover }),
    },
    secrets: { load: async () => ({ ...fake.secrets }), save: async (next) => void (fake.secrets = next) },
    encrypted: () => fake.encrypted,
    onProgress: (progress) => { for (const listener of listeners) listener(progress); },
    returnMs: 10,
  });
  const setup: Omit<Setup, "current"> = {
    ...service,
    onProgress(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
  return Object.assign(fake, { setup });
}
