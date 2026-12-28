import { createContext, type RefObject, useContext, useRef } from "react";

// Radix gives focus back to a dialog's trigger only. A dialog opened by state has none, so the
// element that had focus when it opened is remembered and gets it back.

export const OpenerContext = createContext<RefObject<HTMLElement | null> | null>(null);

/** A menu item is gone by the time its dialog closes; its menu's button stands in for it. */
function focusedElement(): HTMLElement | null {
  const active = document.activeElement;
  if (!(active instanceof HTMLElement) || active === document.body) return null;
  const menu = active.closest('[role="menu"]');
  return menu ? document.getElementById(menu.getAttribute("aria-labelledby") ?? "") : active;
}

/** For a dialog's root. Read during render: by the time effects run, focus has moved into the dialog. */
export function useOpener(open: boolean | undefined): RefObject<HTMLElement | null> {
  const opener = useRef<HTMLElement | null>(null);
  const wasOpen = useRef(false);
  if (open && !wasOpen.current) opener.current = focusedElement();
  wasOpen.current = Boolean(open);
  return opener;
}

/** For a dialog's content. Without an opener to go back to, Radix's own handling stays. */
export function useReturnFocus(onCloseAutoFocus?: (event: Event) => void): (event: Event) => void {
  const opener = useContext(OpenerContext);
  return (event) => {
    onCloseAutoFocus?.(event);
    const target = opener?.current;
    if (event.defaultPrevented || !target?.isConnected) return;
    event.preventDefault();
    target.focus();
  };
}
