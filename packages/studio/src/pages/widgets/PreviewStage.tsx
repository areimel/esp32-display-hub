import { useState } from "react";
import { widgetScene, type SavedWidget, type ThemeId } from "@display-hub/core";
import { ScenePreview } from "@/components/ScenePreview";
import { ThemeToggle } from "@/components/ThemeToggle";
import { PanelSelect, usePreviewPanel } from "./PanelSelect";

/** One widget drawn large, with the display and colours to try it in. Neither choice is saved. */
export function PreviewStage({ saved }: { saved: SavedWidget }) {
  const preview = usePreviewPanel();
  const [theme, setTheme] = useState<ThemeId>("dark");
  const { panel } = preview.current;
  return (
    <div className="min-w-0 space-y-3">
      <div className="flex items-center justify-center rounded-lg bg-stage px-3 py-4 sm:min-h-64 sm:px-6 sm:py-6">
        <ScenePreview scene={widgetScene(saved.widget, theme)} label={saved.name} panel={panel} maxWidth={panel.w * 2} maxHeight={400} />
      </div>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <span aria-hidden className="text-sm text-muted-foreground">Preview on</span>
        <PanelSelect {...preview} />
        <ThemeToggle value={theme} onChange={setTheme} label="Preview colours" />
      </div>
    </div>
  );
}
