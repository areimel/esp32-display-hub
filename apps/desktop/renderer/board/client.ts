import type { BoardSetup } from "../../electron/setup/types.ts";
import { unwrap } from "../unwrap.ts";

const call = <K extends keyof BoardSetup>(method: K) =>
  ((...args: unknown[]) => unwrap(window.displayHub.setup(method, args))) as BoardSetup[K];

/** BoardSetup over the preload bridge. Main does the work, so it carries on whatever this page shows. */
export const boardSetup: BoardSetup = {
  ports: call("ports"),
  boards: call("boards"),
  backup: call("backup"),
  flash: call("flash"),
  wifi: call("wifi"),
  cancel: call("cancel"),
  networks: call("networks"),
  saveNetwork: call("saveNetwork"),
  forgetNetwork: call("forgetNetwork"),
};
