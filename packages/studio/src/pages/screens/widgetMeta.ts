import { CalendarDays, Clock, CloudSun, Image, Newspaper, Type, type LucideIcon } from "lucide-react";
import type { WidgetType } from "@display-hub/core";

export const widgetMeta: Record<WidgetType, { label: string; icon: LucideIcon }> = {
  clock: { label: "Clock", icon: Clock },
  date: { label: "Date", icon: CalendarDays },
  weather: { label: "Weather", icon: CloudSun },
  news: { label: "News", icon: Newspaper },
  text: { label: "Text", icon: Type },
  image: { label: "Picture", icon: Image },
};
