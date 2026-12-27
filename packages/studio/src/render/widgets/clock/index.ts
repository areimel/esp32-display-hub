import type { ClockFace } from "@display-hub/core";
import type { DrawWidget } from "../../types.ts";
import { zonedTime } from "../../time.ts";
import { drawAnalog } from "./analog.ts";
import { drawBinary } from "./binary.ts";
import { drawDigital } from "./digital.ts";
import { drawC3299 } from "./replicas/c3299/index.ts";
import { drawC3437 } from "./replicas/c3437/index.ts";
import { drawC3551 } from "./replicas/c3551/index.ts";
import type { DrawFace } from "./types.ts";
import { drawWord } from "./word.ts";
import { worldTime } from "./worldTime.ts";

const faces: Record<ClockFace, DrawFace> = {
  digital: drawDigital,
  analog: drawAnalog,
  binary: drawBinary,
  word: (p, box, time, _hour24, showDate) => drawWord(p, box, time, showDate),
  c3551: drawC3551,
  c3299: drawC3299,
  c3437: drawC3437,
};

export const drawClock: DrawWidget<"clock"> = (p, box, widget, env) =>
  faces[widget.face](
    p, box, zonedTime(env.now, env.settings), env.settings.hour24, widget.showDate,
    worldTime(widget, env.now, env.settings, p.mono),
  );
