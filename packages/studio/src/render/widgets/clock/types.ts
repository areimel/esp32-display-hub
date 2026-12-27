import type { Painter } from "../../painter.ts";
import type { ZonedTime } from "../../time.ts";
import type { Box } from "../../types.ts";

/** Draws one clock face inside `box`; copes with any box from 32x32 up. */
export type DrawFace = (p: Painter, box: Box, time: ZonedTime, hour24: boolean, showDate: boolean) => void;
