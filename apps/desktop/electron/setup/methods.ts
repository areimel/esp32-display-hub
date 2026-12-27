import { z } from "zod";
import type { BoardSetup } from "./types.ts";

const port = z.strictObject({ name: z.string().min(1).max(100), id: z.string().min(1).max(500) });
const ssid = z.string().min(1).max(32);
const password = z.string().max(64);
const network = z.union([z.strictObject({ saved: ssid }), z.strictObject({ ssid, password, remember: z.boolean() })]);

/** Every BoardSetup call the studio and the command line may make, and what it must send. */
export const setupMethods = {
  ports: z.tuple([]),
  boards: z.tuple([]),
  backup: z.tuple([port]),
  flash: z.tuple([z.strictObject({ port, board: z.string().min(1).max(100), backup: z.boolean(), erase: z.boolean(), network: network.nullable() })]),
  wifi: z.tuple([z.strictObject({ port, network })]),
  cancel: z.tuple([]),
  networks: z.tuple([]),
  saveNetwork: z.tuple([ssid, password]),
  forgetNetwork: z.tuple([ssid]),
} satisfies { [K in keyof BoardSetup]: z.ZodType };
