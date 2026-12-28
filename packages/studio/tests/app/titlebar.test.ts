import { describe, expect, it } from "vitest";
import { DEFAULT_MODE, isAppearanceMode, resolveTheme } from "@/app/appearance";
import { displayStatus } from "@/app/titlebar/status";

describe("displayStatus", () => {
  const devices = [{ id: "a" }, { id: "b" }, { id: "c" }];

  it("counts only paired displays that are online", () => {
    const status = { a: { link: "online" }, b: { link: "connecting" }, gone: { link: "online" } } as const;
    expect(displayStatus(devices, status)).toEqual({ text: "1 of 3 online", online: 1 });
  });

  it("treats a display with no status as not online", () => {
    expect(displayStatus(devices, {})).toEqual({ text: "0 of 3 online", online: 0 });
  });

  it("says when nothing is paired", () => {
    expect(displayStatus([], {})).toEqual({ text: "No displays", online: 0 });
  });
});

describe("resolveTheme", () => {
  it("follows a choice over the system", () => {
    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");
  });

  it("follows the system when asked to, or before the choice is known", () => {
    for (const mode of ["system", null] as const) {
      expect(resolveTheme(mode, true)).toBe("dark");
      expect(resolveTheme(mode, false)).toBe("light");
    }
  });
});

describe("isAppearanceMode", () => {
  it("accepts the three modes and nothing else", () => {
    expect(["system", "light", "dark", DEFAULT_MODE].every(isAppearanceMode)).toBe(true);
    expect([undefined, null, "", "Dark", 1, {}].some(isAppearanceMode)).toBe(false);
  });
});
