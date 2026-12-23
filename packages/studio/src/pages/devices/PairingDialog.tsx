import { CircleCheck, LoaderCircle } from "lucide-react";
import { Button } from "@/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/ui/dialog";
import { CodeStep, DetailsStep } from "./PairingSteps";
import type { Pairing, PairStep } from "./usePairing";

const titles: Record<Exclude<PairStep["name"], "closed">, string> = {
  starting: "Contacting the display",
  code: "Enter the code",
  failed: "Pairing did not work",
  details: "Name your display",
  done: "Display paired",
};

export function PairingDialog({ pairing }: { pairing: Pairing }) {
  const { step, target, close, start, submit, finish } = pairing;
  if (step.name === "closed" || !target) return null;
  const restart = () => void start(target);
  const description = {
    starting: `Asking ${target.label} to show a code.`,
    code: `${target.label} is showing a 6-digit code. Type it here.`,
    failed: step.name === "failed" ? step.message : "",
    details: "Call it something you will recognise, and pick what it plays.",
    done: step.name === "done" ? `${step.deviceName} is ready.` : "",
  }[step.name];

  return (
    <Dialog open onOpenChange={(open) => !open && close()}>
      <DialogContent className="sm:max-w-md" onInteractOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">{titles[step.name]}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {step.name === "starting" && (
          <LoaderCircle aria-hidden className="mx-auto my-6 size-8 animate-spin text-primary motion-reduce:animate-none" />
        )}
        {step.name === "code" && (
          <CodeStep key={step.deadline} {...step} onSubmit={(code) => void submit(code)} onRestart={restart} onCancel={close} />
        )}
        {step.name === "failed" && (
          <DialogFooter>
            <Button variant="outline" onClick={close}>Close</Button>
            <Button onClick={restart}>Try again</Button>
          </DialogFooter>
        )}
        {step.name === "details" && <DetailsStep device={step.device} onSaved={finish} />}
        {step.name === "done" && (
          <>
            <CircleCheck aria-hidden className="mx-auto my-2 size-12 text-primary" />
            <DialogFooter><Button onClick={close}>Done</Button></DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
