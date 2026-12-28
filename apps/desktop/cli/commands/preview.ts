import { panelSchema, type HubState, type Panel, type Scene } from "@display-hub/core";
import { writeFile } from "node:fs/promises";
import { UsageError, type Context, type Options, type Output } from "../command.ts";
import { findDisplay } from "../find.ts";
import { visible } from "../safe.ts";

const DEFAULT_SIZE = "320x240";

export const PREVIEW_FLAGS = "--out <file.png> [--display <display> | --size 320x240 [--round] [--mono]]";
export const previewOptions = {
  out: { type: "string" }, display: { type: "string" }, size: { type: "string" }, round: { type: "boolean" }, mono: { type: "boolean" },
} satisfies Options;

function panelFor(context: Context, state: HubState): Panel {
  const display = context.text("display");
  const size = context.text("size");
  const shape = context.flag("round") || context.flag("mono");
  if (display !== undefined) {
    if (size !== undefined || shape) throw new UsageError("Use --display, or --size with --round and --mono, not both.");
    return findDisplay(state, display).panel;
  }
  const match = /^(\d+)x(\d+)$/.exec(size ?? DEFAULT_SIZE);
  const panel = panelSchema.safeParse({ w: Number(match?.[1]), h: Number(match?.[2]), round: context.flag("round"), mono: context.flag("mono") });
  if (!panel.success) throw new UsageError(`Write the size as width x height from 32 to 2048, such as ${DEFAULT_SIZE}.`);
  return panel.data;
}

/** Writes a scene to the --out file, as the chosen panel would show it. */
export async function drawPreview(context: Context, state: HubState, scene: Scene): Promise<Output> {
  const out = context.text("out");
  if (out === undefined) throw new UsageError("Say where to write the picture with --out file.png.");
  const panel = panelFor(context, state);
  const file = context.path(out);
  await writeFile(file, Buffer.from(await context.client.host.preview(scene, panel), "base64"));
  return { json: { file, ...panel }, text: `Wrote ${visible(file)} (${panel.w}x${panel.h}).` };
}
