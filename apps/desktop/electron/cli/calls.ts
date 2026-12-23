import { panelSchema, screenSchema, type HubApi } from "@display-hub/core";
import { z } from "zod";
import type { Reply } from "../ipc/channels.ts";
import { callChecked, dispatch, methods, type Method } from "../ipc/methods.ts";
import type { Access, HostApi } from "./wire.ts";

const hostMethods = {
  info: z.tuple([]),
  open: z.tuple([]),
  preview: z.tuple([screenSchema, panelSchema]),
  importPicture: z.tuple([z.base64()]),
} satisfies { [K in keyof HostApi]: z.ZodType };

/** What each call needs. Written out in full, so a new call cannot be added without deciding. */
const needs: Record<Method | keyof HostApi, Access> = {
  getState: "read", searchPlaces: "read", info: "read", open: "read", preview: "read", importPicture: "read",
  saveScreen: "full", deleteScreen: "full", savePlaylist: "full", deletePlaylist: "full", saveSettings: "full",
  updateDevice: "full", startPairing: "full", finishPairing: "full", cancelPairing: "full", removeDevice: "full",
  identifyDevice: "full", stepDevice: "full", refreshData: "full",
};

export const READ_ONLY = "The command line is read only. Change that in Display Hub under Settings.";

export async function answer(hub: HubApi, host: HostApi, access: Access, method: unknown, args: unknown): Promise<Reply> {
  if (typeof method === "string" && Object.hasOwn(needs, method) && access === "read" && needs[method as Method] === "full") {
    return { ok: false, message: READ_ONLY };
  }
  return typeof method === "string" && Object.hasOwn(methods, method) ? dispatch(hub, method, args) : callChecked(hostMethods, host, method, args);
}
