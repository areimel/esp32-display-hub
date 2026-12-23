import { describe, expect, it } from "vitest";
import { pageFromHash } from "@/app/nav";
import { brightnessPercent, healthWords, parseTarget } from "@/pages/devices/format";
import { countdown } from "@/pages/devices/PairingSteps";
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
  it("reports only what is known", () => {
    expect(healthWords(onlineStatus(null, { battery: 76, charging: true, rssi: -67 }))).toBe("Battery 76%, charging. Wi-Fi fair");
    expect(healthWords(offlineStatus())).toBe("");
    expect(healthWords(undefined)).toBe("");
  });

  it("formats brightness, countdown and page", () => {
    expect(brightnessPercent(255)).toBe(100);
    expect(brightnessPercent(1)).toBe(1);
    expect(countdown(65)).toBe("1:05");
    expect(pageFromHash("#settings")).toBe("settings");
    expect(pageFromHash("#nope")).toBe("devices");
  });
});
