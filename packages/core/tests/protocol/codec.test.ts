import { linkProof } from "../../src/protocol/proof.ts";
import { describe, expect, it } from "vitest";
import {
  decodeStrip, encodeMessage, encodeStrip, parseAppMessage, parseDeviceMessage,
} from "../../src/protocol/codec.ts";
import type { PixelFormat, Strip } from "../../src/protocol/messages.ts";
import { fromHex, toHex, vectors } from "./helpers.ts";

describe("messages", () => {
  it.each(vectors.deviceMessages)("device message $t round trips", (msg) => {
    expect(parseDeviceMessage(JSON.stringify(msg))).toEqual(msg);
    expect(parseDeviceMessage(encodeMessage(parseDeviceMessage(JSON.stringify(msg))!))).toEqual(msg);
  });

  it.each(vectors.appMessages)("app message $t round trips", (msg) => {
    const parsed = parseAppMessage(JSON.stringify(msg));
    expect(parsed).toEqual(msg);
    expect(parseAppMessage(encodeMessage(parsed!))).toEqual(msg);
  });

  it.each(vectors.badAppMessages)("rejects %j", (text) => {
    expect(parseAppMessage(text)).toBeNull();
    expect(parseDeviceMessage(text)).toBeNull();
  });
});

describe("strips", () => {
  it.each(vectors.strips)("$name", (v) => {
    const bytes = fromHex(v.hex);
    const strip = decodeStrip(bytes, v, v.format as PixelFormat) as Strip;
    expect(strip).toMatchObject({ seq: v.seq, y: v.y, rows: v.rows, last: v.last });
    expect(toHex(encodeStrip(strip))).toBe(v.hex);
  });

  it.each(vectors.badStrips)("rejects: $name", (v) => {
    expect(decodeStrip(fromHex(v.hex), v, v.format as PixelFormat)).toHaveProperty("error");
  });

  it("reads a strip that is a view into a larger buffer", () => {
    const v = vectors.strips[0]!;
    const padded = fromHex(`ffffff${v.hex}`).subarray(3);
    expect(decodeStrip(padded, v, "rgb565")).toMatchObject({ seq: v.seq, y: v.y });
  });
});

it("proves the token as in the vectors", () => {
  const { token, displayNonce, appNonce, app, display } = vectors.proof;
  expect(linkProof(token, "app", displayNonce, appNonce)).toBe(app);
  expect(linkProof(token, "display", displayNonce, appNonce)).toBe(display);
});
