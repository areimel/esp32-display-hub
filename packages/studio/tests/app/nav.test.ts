import { afterEach, describe, expect, it, vi } from "vitest";
import { defaultWidget } from "@display-hub/core";
import { pageFromHash, pages } from "@/app/nav";
import { widgetMeta, widgetTypes } from "@/components/widgetMeta";

describe("navigation", () => {
  it("lists the pages in order", () => {
    expect(pages.map((p) => p.label)).toEqual(["Devices", "Add Device", "Widgets", "Playlists", "Settings"]);
  });

  it("reads the page from the address", () => {
    for (const { id } of pages) expect(pageFromHash(`#${id}`)).toBe(id);
    expect(pageFromHash("#screens")).toBe("widgets");
    expect(pageFromHash("#nothing")).toBe("devices");
    expect(pageFromHash("")).toBe("devices");
  });

  it("orders every widget category once", () => {
    expect([...widgetTypes].sort()).toEqual(Object.keys(widgetMeta).sort());
  });
});

describe("widget session", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("opens the Widgets page, and never drops unsaved changes", async () => {
    const window = { location: { hash: "" }, addEventListener: vi.fn(), removeEventListener: vi.fn() };
    vi.stubGlobal("window", window);
    const { discardAndOpen, keepEditing, openWidget, setWidgetSession } = await import("@/pages/widgets/session");
    const saved = { id: "a", name: "Note", widget: defaultWidget("text") };
    openWidget(saved, "edit");
    expect(window.location.hash).toBe("widgets");
    setWidgetSession({ draft: { ...saved, name: "Changed" }, isNew: false, mode: "edit", dirty: true });
    window.location.hash = "playlists";
    openWidget({ ...saved, id: "b" });
    // It asks first, from wherever the request came.
    expect(window.location.hash).toBe("playlists");
    keepEditing();
    expect(window.location.hash).toBe("widgets");
    // The draft is still dirty, so leaving the page is still guarded.
    expect(window.removeEventListener).toHaveBeenCalledTimes(1);
    openWidget({ ...saved, id: "b" });
    discardAndOpen();
    expect(window.removeEventListener).toHaveBeenCalledTimes(2);
    setWidgetSession(null);
  });
});
