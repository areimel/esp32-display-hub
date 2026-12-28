import { Fragment, useRef } from "react";
import { Menu } from "lucide-react";
import { useAction } from "@/app/hub";
import type { ShellHost } from "@/app/shellHost";
import { BarButton } from "@/app/titlebar/BarButton";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuShortcut, DropdownMenuTrigger } from "@/ui/dropdown-menu";

/**
 * The host's menu. Entries such as Paste act on whatever has focus, so focus goes back to where it was
 * before the menu opened, and only then does the entry run.
 */
export function AppMenu({ shell }: { shell: ShellHost }) {
  const act = useAction();
  const before = useRef<Element | null>(null);
  const chosen = useRef<string | null>(null);
  // Read on the way in: by the time onOpenChange reports, the menu has already taken focus.
  const remember = () => {
    before.current = document.activeElement;
    chosen.current = null;
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <BarButton label="Menu" onPointerDown={remember} onKeyDown={remember}><Menu aria-hidden /></BarButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="min-w-56 motion-reduce:animate-none"
        onCloseAutoFocus={(event) => {
          const id = chosen.current;
          if (!id) return; // dismissed: focus returns to the button as usual
          chosen.current = null;
          event.preventDefault();
          if (before.current instanceof HTMLElement) before.current.focus();
          void act(() => shell.run(id));
        }}
      >
        {shell.menu.map((group, index) => (
          <Fragment key={group[0]?.id ?? index}>
            {index > 0 && <DropdownMenuSeparator />}
            {group.map(({ id, label, shortcut }) => (
              <DropdownMenuItem key={id} onSelect={() => { chosen.current = id; }}>
                {label}
                {shortcut && <DropdownMenuShortcut>{shortcut}</DropdownMenuShortcut>}
              </DropdownMenuItem>
            ))}
          </Fragment>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
