import { HOST_PATTERN } from "../platform/socket.ts";
import { deviceSchema, playlistSchema, savedWidgetSchema, settingsSchema, showSchema, type HubApi } from "@display-hub/core";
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
  show: showSchema.optional(),
});

/** Every HubApi call the window may make, with the arguments it must send. Nothing else is reachable. */
export const methods = {
  getState: z.tuple([]),
  saveWidget: z.tuple([savedWidgetSchema]),
  deleteWidget: z.tuple([id]),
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

/** Checks a call against a table of allowed methods, then makes it. Failures are messages, never throws. */
export async function callChecked(table: Record<string, z.ZodType>, target: object, method: unknown, args: unknown): Promise<Reply> {
  if (typeof method !== "string" || !Object.hasOwn(table, method)) return failure("That action is not available.");
  const parsed = table[method]!.safeParse(args);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return failure(`Invalid value${issue ? `: ${issue.message}` : ""}`);
  }
  try {
    const call = (target as Record<string, (...values: unknown[]) => unknown>)[method]!;
    return { ok: true, value: await call.apply(target, parsed.data as unknown[]) };
  } catch (error) {
    return failure(error instanceof Error ? error.message : String(error));
  }
}

export const dispatch = (hub: HubApi, method: unknown, args: unknown): Promise<Reply> => callChecked(methods, hub, method, args);
