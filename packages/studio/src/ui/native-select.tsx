import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** The browser's own select, for long lists where typing to jump matters more than looks. */
export function NativeSelect({ className, ...props }: ComponentProps<"select">) {
  return (
    <select
      {...props}
      className={cn("h-9 w-full rounded-md border border-input bg-popover px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50", className)}
    />
  );
}
