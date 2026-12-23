import type { WidgetRegistry } from "../types.ts";
import { drawClock } from "./clock/index.ts";
import { drawDate } from "./date.ts";
import { drawImage } from "./image.ts";
import { drawNews } from "./news.ts";
import { drawText } from "./text.ts";
import { drawWeather } from "./weather/index.ts";

export const widgets: WidgetRegistry = {
  clock: drawClock,
  date: drawDate,
  weather: drawWeather,
  news: drawNews,
  text: drawText,
  image: drawImage,
};
