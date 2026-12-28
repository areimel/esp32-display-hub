import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

const STEPS = ["Plug it in and choose its port", "Install Display Hub", "Join your WiFi", "Pair it"];

/** The numbered steps of setting up a board, with the current step's form (`children`) under it. */
export function SetupSteps({ current, children }: { current: 1 | 2 | 3 | 4; children: ReactNode }) {
  return (
    <ol className="flex flex-col gap-3">
      {STEPS.map((title, i) => {
        const on = i + 1 === current;
        return (
          <li key={title} aria-current={on ? "step" : undefined} className="flex gap-3">
            <span
              aria-hidden
              className={cn("flex size-6 shrink-0 items-center justify-center rounded-full border border-input text-xs font-semibold",
                on && "border-primary bg-primary text-primary-foreground")}
            >
              {i + 1}
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <span className={on ? "font-semibold" : "text-muted-foreground"}>{title}</span>
              {on && children}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
