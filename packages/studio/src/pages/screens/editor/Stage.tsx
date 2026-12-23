import { Moon, Sun } from "lucide-react";
import type { LayoutId, Screen } from "@display-hub/core";
import { ScreenPreview } from "@/components/ScreenPreview";
import { describePanel, type PreviewPanel } from "@/components/panels";
import { cn } from "@/lib/utils";
import { Segmented } from "../Segmented";
import { LayoutPicker } from "../LayoutDiagram";
import { HitAreas } from "./HitAreas";

/** The screen itself: its layout and theme, a large preview and the same screen on other shapes. */
export function Stage({ screen, panels, current, names, selected, onPanel, onSelect, onChange, onLayout, hidden }: {
  screen: Screen;
  panels: PreviewPanel[];
  current: PreviewPanel;
  names: string[];
  selected: number;
  onPanel: (id: string) => void;
  onSelect: (cell: number) => void;
  onChange: (screen: Screen) => void;
  onLayout: (layout: LayoutId) => void;
  /** Widgets the chosen layout has no room for. */
  hidden: number;
}) {
  const { panel } = current;
  // As tall as --stage-height allows (lower on phones, where it stays in view), up to twice the panel.
  const width = `min(${panel.w * 2 + 18}px, calc(var(--stage-height) * ${panel.w / panel.h} + 18px))`;

  return (
    <div className="min-w-0 max-lg:contents lg:space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <LayoutPicker value={screen.layout} panel={panel} onPick={onLayout} />
        <Segmented
          className="w-auto"
          label="Theme"
          value={screen.theme}
          choices={[
            { value: "dark", label: <><Moon aria-hidden />Dark</> },
            { value: "light", label: <><Sun aria-hidden />Light</> },
          ]}
          onChange={(theme) => onChange({ ...screen, theme })}
        />
      </div>
      {hidden > 0 && (
        <p role="status" className="text-sm text-muted-foreground">
          {hidden === 1 ? "1 widget does" : `${hidden} widgets do`} not fit this layout and will be dropped when you save.
        </p>
      )}

      <div className="z-[5] bg-background [--stage-height:180px] max-lg:sticky max-lg:top-26 max-lg:-mx-4 max-lg:px-4 max-lg:py-1 sm:max-lg:top-16 lg:[--stage-height:400px]">
        <div className="flex items-center justify-center rounded-lg bg-black/35 px-3 py-3 lg:min-h-64 lg:px-6 lg:py-6">
          <div className="relative w-full" style={{ maxWidth: width }}>
            <ScreenPreview screen={screen} panel={panel} />
            <HitAreas screen={screen} panel={panel} names={names} selected={selected} onSelect={onSelect} />
          </div>
        </div>
      </div>
      <div className="space-y-4 max-lg:order-last">
        <p className="text-center text-sm text-muted-foreground">
          <span className="font-medium text-foreground">{current.label}</span>, {describePanel(panel)}
        </p>

        <div role="group" aria-label="Preview on another display" className="flex gap-2 overflow-x-auto border-t pt-3 pb-1">
          {panels.map((p) => (
            <button
              key={p.id}
              type="button"
              aria-pressed={p.id === current.id}
              aria-label={`${p.label}, ${describePanel(p.panel)}`}
              onClick={() => onPanel(p.id)}
              className={cn(
                "flex w-28 shrink-0 flex-col items-center justify-end gap-2 rounded-md border border-transparent p-2 text-xs text-muted-foreground outline-none hover:bg-accent/60 focus-visible:ring-[3px] focus-visible:ring-ring/60",
                p.id === current.id && "border-primary text-foreground",
              )}
            >
              <span className="pointer-events-none flex h-16 w-full items-center">
                <ScreenPreview screen={screen} panel={p.panel} maxWidth={78} maxHeight={46} />
              </span>
              <span className="w-full truncate text-center">{p.label}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
