import type { Painter } from "../../painter.ts";
import type { ZonedTime } from "../../time.ts";
import type { Box } from "../../types.ts";
import type { WorldTime } from "./worldTime.ts";

/**
 * Draws one clock face inside `box`; copes with any box from 32x32 up. `time` is always home time;
 * only `world` faces use `world`.
 */
export type DrawFace = (p: Painter, box: Box, time: ZonedTime, hour24: boolean, showDate: boolean, world: WorldTime) => void;
