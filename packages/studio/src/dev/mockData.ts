import type { Device, DeviceStatus, FoundDevice, NewsFeed, Panel, Place, WeatherNow } from "@display-hub/core";

const panel = (w: number, h: number, extra: Partial<Panel> = {}): Panel => ({ w, h, round: false, mono: false, ...extra });

export const mockPlaces: Place[] = [
  { name: "Portland", region: "Oregon, United States", lat: 45.52, lon: -122.68 },
  { name: "Portland", region: "Maine, United States", lat: 43.66, lon: -70.26 },
  { name: "London", region: "England, United Kingdom", lat: 51.51, lon: -0.13 },
  { name: "Berlin", region: "Germany", lat: 52.52, lon: 13.41 },
  { name: "Tokyo", region: "Japan", lat: 35.68, lon: 139.69 },
  { name: "Melbourne", region: "Victoria, Australia", lat: -37.81, lon: 144.96 },
];

export const mockDevice = (id: string, name: string, model: string, host: string, size: Panel, playlistId: string | null): Device =>
  ({ id, name, model, host, port: 7780, panel: size, brightness: 160, playlistId });

export const mockDevices = (playlistIds: string[]): Device[] => {
  const pick = (i: number) => playlistIds[i % Math.max(1, playlistIds.length)] ?? null;
  return [
    mockDevice("a0b1c2d3e401", "Desk", "CYD", "192.168.1.41", panel(320, 240), pick(0)),
    mockDevice("a0b1c2d3e402", "Hallway", "M5Stack StopWatch", "192.168.1.42", panel(466, 466, { round: true }), pick(1)),
    mockDevice("a0b1c2d3e403", "Kitchen e-ink", "XTEINK X4", "192.168.1.43", panel(800, 480, { mono: true }), pick(0)),
  ];
};

export const mockFound = (): FoundDevice[] => [
  { id: "a0b1c2d3e404", name: "displayhub-e404", model: "Stick-S3", host: "192.168.1.57", port: 7780, panel: panel(240, 135), paired: false },
  { id: "a0b1c2d3e405", name: "displayhub-e405", model: "NM-TV", host: "192.168.1.63", port: 7780, panel: panel(240, 240), paired: true },
];

export const onlineStatus = (screenId: string | null, extra: Partial<DeviceStatus> = {}): DeviceStatus =>
  ({ link: "online", screenId, itemIndex: 0, battery: null, charging: false, rssi: -58, error: null, ...extra });

export const offlineStatus = (extra: Partial<DeviceStatus> = {}): DeviceStatus =>
  onlineStatus(null, { link: "offline", rssi: null, ...extra });

export const mockWeather = (place: string, units: WeatherNow["units"], now: number): WeatherNow => {
  const t = (celsius: number) => (units === "metric" ? celsius : Math.round(celsius * 1.8 + 32));
  return { place, units, temp: t(7), high: t(9), low: t(3), humidity: 82, wind: units === "metric" ? 14 : 9, code: 61, isDay: true, fetchedAt: now };
};

export const mockNews = (now: number): NewsFeed => ({
  title: "World news",
  items: [
    "Night trains return to three more European routes",
    "City library lends out tools alongside its books",
    "Winter swimmers report record turnout on the coast",
    "Researchers map a river that moves underground",
    "Repair cafés double in number over the past year",
  ].map((title, i) => ({ title, publishedAt: now - (i + 1) * 3_600_000 })),
  fetchedAt: now,
});
