import type { DrawWidget } from "../../types.ts";
import { zonedTime } from "../../time.ts";
import { drawAnalog } from "./analog.ts";
import { drawBinary } from "./binary.ts";
import { drawDigital } from "./digital.ts";
import { drawWord } from "./word.ts";

export const drawClock: DrawWidget<"clock"> = (p, box, widget, env) => {
  const time = zonedTime(env.now, env.settings);
  const { hour24 } = env.settings;
  if (widget.face === "word") return drawWord(p, box, time, widget.showDate);
  const face = { digital: drawDigital, analog: drawAnalog, binary: drawBinary }[widget.face];
  face(p, box, time, hour24, widget.showDate);
};
