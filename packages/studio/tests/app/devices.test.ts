import { describe, expect, it } from "vitest";
import { newPage, type Playlist } from "@display-hub/core";
import { pageFromHash } from "@/app/nav";
import { parseTarget } from "@/pages/add/address";
import { brightnessPercent, pagePosition, statusLine } from "@/pages/devices/format";
import { countdown } from "@/pages/add/PairingSteps";
import { offlineStatus, onlineStatus } from "@/dev/mockData";

describe("parseTarget", () => {
  it("uses the default port and accepts host:port or a pasted URL", () => {
    expect(parseTarget(" 192.168.1.5 ", "")).toEqual({ host: "192.168.1.5", port: 7780 });
    expect(parseTarget("screen.local:8000", "")).toEqual({ host: "screen.local", port: 8000 });
    expect(parseTarget("ws://192.168.1.5:9/ws", "")).toEqual({ host: "192.168.1.5", port: 9 });
  });

  it("explains what is wrong", () => {
    expect(parseTarget("", "")).toHaveProperty("error");
    expect(parseTarget("host", "70000")).toHaveProperty("error");
    expect(parseTarget("host", "abc")).toHaveProperty("error");
  });
});

describe("device words", () => {
  const device = { model: "CYD", panel: { w: 320, h: 240, round: false, mono: false } };

  it("says the battery when there is one, else the Wi-Fi, and only what is known", () => {
    expect(statusLine(device, onlineStatus({ battery: 76, charging: true, rssi: -67 }))).toBe("Online · CYD, 320×240 · Battery 76%, charging");
    expect(statusLine(device, onlineStatus({ rssi: -67 }))).toBe("Online · CYD, 320×240 · Wi-Fi fair");
    expect(statusLine(device, offlineStatus({ battery: 41 }))).toBe("Offline · CYD, 320×240 · Battery 41%");
    expect(statusLine(device, offlineStatus())).toBe("Offline · CYD, 320×240");
    expect(statusLine(device, undefined)).toBe("Offline · CYD, 320×240");
  });

  it("counts the page a display is on among all of them", () => {
    const playlist: Playlist = { id: "p", name: "P", pages: [newPage("a"), newPage("b"), newPage("c")] };
    expect(pagePosition(playlist, onlineStatus({ pageId: "b", pageIndex: 1 }))).toBe("2 of 3");
    expect(pagePosition(playlist, onlineStatus())).toBeNull();
    expect(pagePosition({ ...playlist, pages: [] }, undefined)).toBeNull();
  });

  it("formats brightness, countdown and page", () => {
    expect(brightnessPercent(255)).toBe(100);
    expect(brightnessPercent(1)).toBe(1);
    expect(countdown(65)).toBe("1:05");
    expect(pageFromHash("#settings")).toBe("settings");
    expect(pageFromHash("#nope")).toBe("devices");
  });
});
