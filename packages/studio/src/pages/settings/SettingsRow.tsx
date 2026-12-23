import type { ReactNode } from "react";

/** One setting: what it is on the left, the control on the right; stacked on narrow screens. */
export function SettingsRow({ title, hint, children }: { title: string; hint: ReactNode; children: ReactNode }) {
  return (
    <section className="grid gap-x-8 gap-y-3 border-b py-6 sm:grid-cols-[14rem_minmax(0,1fr)]">
      <div>
        <h2 className="font-display text-xl leading-tight font-semibold">{title}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{hint}</p>
      </div>
      <div className="flex min-w-0 flex-col items-start gap-3">{children}</div>
    </section>
  );
}
