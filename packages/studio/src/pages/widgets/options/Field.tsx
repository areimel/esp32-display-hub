import { type ReactNode, useId } from "react";

/** A titled control with the problem, if any, right under it. */
export function Field({ label, problem, children }:
  { label: string; problem?: string; children: (ids: { id: string; "aria-describedby"?: string; "aria-invalid"?: boolean }) => ReactNode }) {
  const id = useId();
  const problemId = `${id}-problem`;
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium">{label}</label>
      {children({ id, "aria-describedby": problem ? problemId : undefined, "aria-invalid": problem ? true : undefined })}
      {problem && <p id={problemId} className="text-sm text-destructive">{problem}</p>}
    </div>
  );
}
