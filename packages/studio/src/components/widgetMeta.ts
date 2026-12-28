import { CalendarDays, Clock, CloudSun, Image, Newspaper, Type, type LucideIcon } from "lucide-react";
import type { WidgetType } from "@display-hub/core";

/** What each category of widget is called and drawn with. */
export const widgetMeta: Record<WidgetType, { label: string; plural: string; icon: LucideIcon }> = {
  clock: { label: "Clock", plural: "Clocks", icon: Clock },
  weather: { label: "Weather", plural: "Weather", icon: CloudSun },
  news: { label: "News", plural: "News", icon: Newspaper },
  text: { label: "Text", plural: "Text", icon: Type },
  image: { label: "Picture", plural: "Pictures", icon: Image },
  date: { label: "Date", plural: "Dates", icon: CalendarDays },
};

/** The order categories are listed in. */
export const widgetTypes: readonly WidgetType[] = ["clock", "weather", "news", "text", "image", "date"];
