import { spawn } from "node:child_process";
import { text } from "node:stream/consumers";
import { askHidden } from "./prompt.ts";
import { run } from "./run.ts";

// `dhub status | head -1` closes the pipe early; that is not a failure.
for (const stream of [process.stdout, process.stderr]) {
  stream.on("error", (error: NodeJS.ErrnoException) => {
    if (error.code !== "EPIPE") throw error;
    process.exit(Number(process.exitCode ?? 0));
  });
}

/** Installed, this runs on the app's own executable, so that executable is the app. */
function launch(): void {
  const env = { ...process.env };
  delete env["ELECTRON_RUN_AS_NODE"];
  spawn(process.execPath, [], { detached: true, stdio: "ignore", env }).unref();
}

const { env } = process;
void run(process.argv.slice(2), {
  out: (line) => void process.stdout.write(`${line}\n`),
  err: (line) => void process.stderr.write(`${line}\n`),
  // `pnpm cli` runs from the repository root; paths are still meant from where it was typed.
  cwd: (env["npm_lifecycle_event"] === "cli" && env["INIT_CWD"]) || process.cwd(),
  env,
  stdin: () => text(process.stdin),
  tty: { stdin: Boolean(process.stdin.isTTY), stderr: Boolean(process.stderr.isTTY) },
  secret: (question) => askHidden(question, process.stdin, process.stderr),
  write: (chunk) => void process.stderr.write(chunk),
  onInterrupt(listener) {
    const stop = (): void => {
      listener();
      process.exit(130);
    };
    process.once("SIGINT", stop);
    return () => void process.off("SIGINT", stop);
  },
  launch: process.versions["electron"] ? launch : null,
}).then((code) => (process.exitCode = code));
