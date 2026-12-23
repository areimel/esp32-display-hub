import type { HubApi } from "@display-hub/core";
import { describe, expect, it, vi } from "vitest";
import { dispatch } from "../electron/ipc/methods.ts";

const fakeHub = () => ({ updateDevice: vi.fn(), stepDevice: vi.fn(), startPairing: vi.fn().mockResolvedValue({ ok: true, expires: 60 }), finishPairing: vi.fn() });
const call = (hub: ReturnType<typeof fakeHub>, method: unknown, args: unknown) => dispatch(hub as unknown as HubApi, method, args);

describe("IPC dispatch", () => {
  it("refuses anything that is not a listed method", async () => {
    for (const method of ["subscribe", "constructor", "__proto__", "stop", 4, undefined]) {
      expect(await call(fakeHub(), method, [])).toMatchObject({ ok: false });
    }
  });

  it("validates every argument before the hub sees it", async () => {
    const hub = fakeHub();
    for (const args of [[], ["id"], ["id", 2], ["id", 1, "extra"], "id"]) {
      expect(await call(hub, "stepDevice", args)).toMatchObject({ ok: false });
    }
    expect(await call(hub, "startPairing", [{ host: "evil.example/path?", port: 80 }])).toMatchObject({ ok: false });
    expect(await call(hub, "updateDevice", ["id", { host: "10.0.0.1" }])).toMatchObject({ ok: false });
    expect(await call(hub, "finishPairing", ["12345"])).toEqual({ ok: false, message: "Invalid value: The code is 6 digits." });
    expect(hub.stepDevice).not.toHaveBeenCalled();
    expect(hub.startPairing).not.toHaveBeenCalled();
    expect(hub.updateDevice).not.toHaveBeenCalled();
  });

  it("does not add defaults to a device patch", async () => {
    const hub = fakeHub();
    await call(hub, "updateDevice", ["id", { name: "Kitchen" }]);
    expect(hub.updateDevice.mock.calls[0]).toStrictEqual(["id", { name: "Kitchen" }]);
  });

  it("returns values and readable errors", async () => {
    const hub = fakeHub();
    expect(await call(hub, "startPairing", [{ host: "127.0.0.1", port: 7780 }])).toEqual({ ok: true, value: { ok: true, expires: 60 } });
    hub.stepDevice.mockRejectedValue(new Error("That display is not connected"));
    expect(await call(hub, "stepDevice", ["id", -1])).toEqual({ ok: false, message: "That display is not connected" });
  });
});
