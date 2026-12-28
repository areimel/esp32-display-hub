import { defaultWidget } from "@display-hub/core";
import { describe, expect, it } from "vitest";
import { startDecision, type WidgetSession } from "../../src/pages/widgets/sessionRules.ts";

const session = (id: string, dirty: boolean): NonNullable<WidgetSession> =>
  ({ draft: { id, name: id, widget: defaultWidget("date") }, isNew: false, mode: "edit", dirty });

describe("opening a widget while one is open", () => {
  it("replaces a page with nothing to lose", () => {
    expect(startDecision(null, session("b", false))).toBe("open");
    expect(startDecision(session("a", false), session("b", false))).toBe("open");
  });

  it("returns to unsaved changes when the same widget is asked for", () => {
    expect(startDecision(session("a", true), session("a", false))).toBe("keep");
  });

  it("asks before dropping unsaved changes for another widget", () => {
    expect(startDecision(session("a", true), session("b", false))).toBe("ask");
  });
});
