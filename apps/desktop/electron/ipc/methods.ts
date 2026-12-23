import { HOST_PATTERN } from "../platform/socket.ts";
import { deviceSchema, playlistSchema, screenSchema, settingsSchema, type HubApi } from "@display-hub/core";
import { z } from "zod";
import type { Reply } from "./channels.ts";

const id = z.string().min(1).max(200);
const target = z.strictObject({
  // A name or an address only: nothing that could turn the WebSocket URL into something else.
  host: z.string().trim().regex(HOST_PATTERN, "Enter a host name or IP address."),
  port: z.number().int().min(1).max(65_535),
});
// Written out, not derived with partial(): the schema's defaults would reset what the patch leaves out.
const devicePatch = z.strictObject({
  name: deviceSchema.shape.name.optional(),
  brightness: z.number().int().min(1).max(255).optional(),
  playlistId: id.nullable().optional(),
});

/** Every HubApi call the window may make, with the arguments it must send. Nothing else is reachable. */
export const methods = {
  getState: z.tuple([]),
  saveScreen: z.tuple([screenSchema]),
  deleteScreen: z.tuple([id]),
  savePlaylist: z.tuple([playlistSchema]),
  deletePlaylist: z.tuple([id]),
  saveSettings: z.tuple([settingsSchema]),
  updateDevice: z.tuple([id, devicePatch]),
  startPairing: z.tuple([target]),
  finishPairing: z.tuple([z.string().regex(/^\d{6}$/, "The code is 6 digits.")]),
  cancelPairing: z.tuple([]),
  removeDevice: z.tuple([id]),
  identifyDevice: z.tuple([id]),
  stepDevice: z.tuple([id, z.union([z.literal(1), z.literal(-1)])]),
  searchPlaces: z.tuple([z.string().max(100)]),
  refreshData: z.tuple([]),
} satisfies { [K in Exclude<keyof HubApi, "subscribe">]: z.ZodType };

export type Method = keyof typeof methods;
export const methodNames = Object.keys(methods) as Method[];

const failure = (message: string): Reply => ({ ok: false, message });

export async function dispatch(hub: HubApi, method: unknown, args: unknown): Promise<Reply> {
  if (typeof method !== "string" || !Object.hasOwn(methods, method)) return failure("That action is not available.");
  const parsed = methods[method as Method].safeParse(args);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return failure(`Invalid value${issue ? `: ${issue.message}` : ""}`);
  }
  try {
    const call = hub[method as Method] as (...values: unknown[]) => Promise<unknown>;
    return { ok: true, value: await call.apply(hub, parsed.data as unknown[]) };
  } catch (error) {
    return failure(error instanceof Error ? error.message : String(error));
  }
}
