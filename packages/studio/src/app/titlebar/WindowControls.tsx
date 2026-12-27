import { Copy, Minus, Square, X } from "lucide-react";
import { useAction } from "@/app/hub";
import type { ShellHost, WindowState } from "@/app/shellHost";
import { cn } from "@/lib/utils";

const button = "grid h-full w-[46px] place-items-center text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset motion-reduce:transition-none [&_svg]:size-4";

/**
 * Minimize, maximize or restore, and close. Usable with a dialog open: z-60 and pointer events put them
 * above its overlay, the data attributes keep them from dismissing it (ui/dialog.tsx) and in the
 * accessibility tree, and they never take focus from a field on click.
 */
export function WindowControls({ shell, state }: { shell: ShellHost; state: WindowState }) {
  const act = useAction();
  const maximize = state.maximized ? "Restore" : "Maximize";
  const controls = [
    { id: "minimize", label: "Minimize", icon: Minus },
    { id: "toggle-maximize", label: maximize, icon: state.maximized ? Copy : Square },
    { id: "close", label: "Close", icon: X },
  ] as const;
  // The box stays when empty: a dialog hides from screen readers whatever was not there when it opened.
  const shown = !shell.nativeButtons && !state.fullscreen;
  return (
    <div data-window-controls data-radix-aria-hidden-exclude className={cn("pointer-events-auto relative z-[60] flex self-stretch bg-card", shown && "ml-2 border-l")}>
      {shown && controls.map(({ id, label, icon: Icon }) => (
        <button
          key={id}
          type="button"
          aria-label={label}
          title={label}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => void act(() => shell.run(id))}
          className={cn(button, id === "close" && "hover:bg-destructive hover:text-white", !state.focused && "[&_svg]:opacity-50")}
        >
          <Icon aria-hidden />
        </button>
      ))}
    </div>
  );
}
