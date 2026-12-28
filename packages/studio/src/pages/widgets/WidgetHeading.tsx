import type { ReactNode } from "react";
import type { WidgetType } from "@display-hub/core";
import { ArrowLeft } from "lucide-react";
import { widgetMeta } from "@/components/widgetMeta";
import { Button } from "@/ui/button";

/** The top of a widget page: the way back, the category, the name (`children`) and the actions. */
export function WidgetHeading({ type, onBack, children, actions }:
  { type: WidgetType; onBack: () => void; children: ReactNode; actions: ReactNode }) {
  return (
    <header className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b pb-4">
      <Button variant="ghost" size="icon" aria-label="Back to widgets" onClick={onBack}>
        <ArrowLeft aria-hidden />
      </Button>
      <div className="min-w-0 flex-1 basis-40">
        <p className="text-xs font-medium text-muted-foreground">Widgets · {widgetMeta[type].label}</p>
        {children}
      </div>
      <div className="ml-auto flex flex-wrap items-center gap-2">{actions}</div>
    </header>
  );
}
