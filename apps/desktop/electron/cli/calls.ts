import { panelSchema, screenSchema, type HubApi } from "@display-hub/core";
import { z } from "zod";
import type { Reply } from "../ipc/channels.ts";
import { callChecked, dispatch, methods, type Method } from "../ipc/methods.ts";
import { setupMethods } from "../setup/methods.ts";
import type { BoardSetup } from "../setup/types.ts";
import type { Access, HostApi } from "./wire.ts";

const hostMethods = {
  info: z.tuple([]),
  open: z.tuple([]),
  preview: z.tuple([screenSchema, panelSchema]),
  importPicture: z.tuple([z.base64()]),
} satisfies { [K in keyof HostApi]: z.ZodType };

/** What each call needs. Written out in full, so a new call cannot be added without deciding. */
const needs: Record<Method | keyof HostApi | keyof BoardSetup, Access> = {
  getState: "read", searchPlaces: "read", info: "read", open: "read", preview: "read", importPicture: "read",
  saveScreen: "full", deleteScreen: "full", savePlaylist: "full", deletePlaylist: "full", saveSettings: "full",
  updateDevice: "full", startPairing: "full", finishPairing: "full", cancelPairing: "full", removeDevice: "full",
  identifyDevice: "full", stepDevice: "full", refreshData: "full",
  ports: "read", boards: "read", networks: "read",
  backup: "full", flash: "full", wifi: "full", cancel: "full", saveNetwork: "full", forgetNetwork: "full",
};

export const READ_ONLY = "The command line is read only. Change that in Display Hub under Settings.";

export interface Targets { hub: HubApi; host: HostApi; setup: BoardSetup }

export async function answer({ hub, host, setup }: Targets, access: Access, method: unknown, args: unknown): Promise<Reply> {
  if (typeof method === "string" && Object.hasOwn(needs, method) && access === "read" && needs[method as Method] === "full") {
    return { ok: false, message: READ_ONLY };
  }
  const has = (table: object): boolean => typeof method === "string" && Object.hasOwn(table, method);
  if (has(methods)) return dispatch(hub, method, args);
  return has(setupMethods) ? callChecked(setupMethods, setup, method, args) : callChecked(hostMethods, host, method, args);
}
