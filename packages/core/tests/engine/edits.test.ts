import { describe, expect, it } from "vitest";
import * as edits from "../../src/engine/edits.ts";
import { newPage, setPageCell } from "../../src/model/playlist.ts";
import { device, library, playlist, widget } from "./fakes.ts";

const direct = (id: string) => ({ show: { kind: "widget" as const, id, theme: "light" as const } });
const cell = (widgetId: string) => ({ widgetId, theme: "dark" as const });

describe("edits", () => {
  it("empties cells, drops pages left empty and blanks displays when a widget goes", () => {
    const start = library([device("d1"), device("d2", direct("a")), device("d3", direct("b"))]);
    const both = setPageCell(setPageCell(newPage("both", "columns"), 0, cell("a")), 1, cell("b"));
    const blank = newPage("blank");
    start.playlists = [{ ...playlist("p1", ["a"]), pages: [...playlist("p1", ["a"]).pages, both, blank] }, playlist("p2", ["c"])];
    const next = edits.deleteWidget(start, "a");
    expect(next.widgets.map((w) => w.id)).toEqual(["b", "c"]);
    expect(next.playlists[0]?.pages).toEqual([{ ...both, cells: [null, cell("b")] }, blank]);
    expect(next.devices.map((d) => d.show)).toEqual([device("d1").show, null, direct("b").show]);
    // What the widget did not touch keeps its identity, and the source is left alone.
    expect(next.playlists[1]).toBe(start.playlists[1]);
    expect(next.devices[2]).toBe(start.devices[2]);
    expect(start.playlists[0]?.pages).toHaveLength(3);
    expect(edits.deleteWidget(start, "nope")).toBe(start);
  });

  it("leaves a display without its playlist when that goes", () => {
    const start = library([device("d1"), device("d2", direct("a"))]);
    const next = edits.deletePlaylist(start, "p1");
    expect(next.devices.map((d) => d.show)).toEqual([null, direct("a").show]);
    expect(edits.deletePlaylist(start, "nope")).toBe(start);
  });

  it("keeps the drawn part of a widget when only its name changes", () => {
    const start = library();
    const next = edits.saveWidget(start, widget("a", "Renamed"));
    expect(next.widgets[0]?.name).toBe("Renamed");
    expect(next.widgets[0]?.widget).toBe(start.widgets[0]?.widget);
  });

  it("rejects bad input with a readable message", () => {
    const start = library([device("d1")]);
    const [page] = playlist("p1", ["a"]).pages;
    expect(() => edits.saveWidget(start, widget("x", ""))).toThrow(/Invalid widget \(name\)/);
    expect(() => edits.savePlaylist(start, { id: "p", name: "P", pages: [page!, page!] })).toThrow("two pages share an id");
    expect(() => edits.savePlaylist(start, playlist("p", ["gone"]))).toThrow("a widget that no longer exists");
    expect(() => edits.updateDevice(start, "d1", { show: { kind: "playlist", id: "a" } })).toThrow("That playlist no longer exists");
    expect(() => edits.updateDevice(start, "d1", direct("p1"))).toThrow("That widget no longer exists");
    expect(() => edits.updateDevice(start, "zz", {})).toThrow("not paired");
    expect(() => edits.saveSettings(start, { ...start.settings, timeZone: "Nowhere/At_All" })).toThrow("time zone");
  });

  it("changes what a display shows", () => {
    const start = library([device("d1")]);
    expect(edits.updateDevice(start, "d1", direct("a")).devices[0]?.show).toEqual(direct("a").show);
    expect(edits.updateDevice(start, "d1", { show: null }).devices[0]?.show).toBeNull();
    expect(edits.updateDevice(start, "d1", { name: "Desk" }).devices[0]?.show).toEqual(device("d1").show);
  });

  it("numbers repeated names", () => {
    expect(edits.uniqueName(library([device("Lamp")]), "Lamp")).toBe("Lamp 2");
    expect(edits.uniqueName(library([device("Lamp")]), " lamp ")).toBe("lamp 2");
    expect(edits.uniqueName(library(), "  ")).toBe("Display");
  });
});
