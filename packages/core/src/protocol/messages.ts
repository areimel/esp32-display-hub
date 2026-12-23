import { z } from "zod";
import { panelSchema } from "../model/library.ts";

/**
 * Display protocol v1. The display is a WebSocket server; the app is the client. Reference and
 * flows: docs/protocol.md. The C++ side is firmware/lib/hub; both sides test against
 * packages/core/protocol-vectors.json.
 */
export const PROTOCOL_VERSION = 1;
export const SERVICE_TYPE = "displayhub"; // mDNS _displayhub._tcp
export const DEFAULT_PORT = 7780;
export const WS_PATH = "/ws";

const nonce = z.string().regex(/^[0-9a-f]{32}$/);
const proof = z.string().regex(/^[0-9a-f]{64}$/); // see proof.ts

export const gestures = ["single", "double", "long"] as const;
export type GestureName = (typeof gestures)[number];

/** Pixel formats: rgb565 is big-endian; mono1 is MSB first, 1 = white, rows padded to a byte. */
export const pixelFormats = ["rgb565", "mono1"] as const;
export type PixelFormat = (typeof pixelFormats)[number];

export const deviceMessageSchema = z.discriminatedUnion("t", [
  z.object({
    t: z.literal("hello"),
    v: z.number().int(),
    id: z.string().min(1).max(32), // MAC, lower-case hex, no separators
    model: z.string().max(64),
    fw: z.string().max(64),
    ...panelSchema.shape,
    buttons: z.number().int().min(0),
    paired: z.boolean(),
    /** Largest binary message accepted, header included. */
    maxStrip: z.number().int().min(1024),
    nonce, // new for every connection
  }),
  z.object({ t: z.literal("pairing"), expires: z.number().int() }), // seconds the code stays valid
  z.object({ t: z.literal("paired"), token: z.string().regex(/^[0-9a-f]{32}$/) }),
  z.object({ t: z.literal("ready"), proof: proof.optional() }), // answers `auth`; no proof after `paired`
  z.object({ t: z.literal("denied"), reason: z.enum(["token", "code", "paired", "expired", "auth", "busy"]) }),
  z.object({ t: z.literal("shown"), seq: z.number().int() }),
  z.object({ t: z.literal("button"), i: z.number().int().min(0), g: z.enum(gestures) }),
  z.object({ t: z.literal("status"), battery: z.number().int().min(-1).max(100), charging: z.boolean(), rssi: z.number().int() }),
  z.object({ t: z.literal("pong") }),
  z.object({ t: z.literal("error"), msg: z.string() }),
]);
export type DeviceMessage = z.infer<typeof deviceMessageSchema>;
export type DeviceHello = Extract<DeviceMessage, { t: "hello" }>;

export const appMessageSchema = z.discriminatedUnion("t", [
  z.object({ t: z.literal("pair") }), // show a code on the display
  z.object({ t: z.literal("code"), code: z.string().regex(/^\d{6}$/) }),
  z.object({ t: z.literal("auth"), nonce, proof }),
  // The rest need a paired, authenticated link.
  z.object({ t: z.literal("brightness"), value: z.number().int().min(1).max(255) }),
  z.object({ t: z.literal("identify") }), // flash the display's name for a moment
  z.object({ t: z.literal("unpair") }),
  z.object({ t: z.literal("ping") }),
]);
export type AppMessage = z.infer<typeof appMessageSchema>;

/**
 * Binary strip: 8-byte little-endian header, then `rows` full-width rows of pixels.
 *   u8 type (1)  u8 flags (bit 0 = last strip of the frame)  u16 seq  u16 y  u16 rows
 * A frame may leave unchanged rows out. The display answers {t:"shown", seq} after the last strip.
 */
export const STRIP_HEADER = 8;
export const STRIP_TYPE = 1;
export const STRIP_LAST = 1;
export interface Strip { seq: number; y: number; rows: number; last: boolean; pixels: Uint8Array }

export const formatFor = (panel: { mono: boolean }): PixelFormat => (panel.mono ? "mono1" : "rgb565");
export const rowBytes = (width: number, format: PixelFormat): number => (format === "mono1" ? Math.ceil(width / 8) : width * 2);
