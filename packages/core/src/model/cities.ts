/**
 * The cities a world time clock face can show, from west to east, under the codes printed on such watches.
 * Offsets and summer time come from the IANA zone, so they stay current with the runtime.
 */
export const WORLD_CITIES = {
  PPG: { name: "Pago Pago", zone: "Pacific/Pago_Pago" },
  HNL: { name: "Honolulu", zone: "Pacific/Honolulu" },
  ANC: { name: "Anchorage", zone: "America/Anchorage" },
  YVR: { name: "Vancouver", zone: "America/Vancouver" },
  LAX: { name: "Los Angeles", zone: "America/Los_Angeles" },
  YEA: { name: "Edmonton", zone: "America/Edmonton" },
  DEN: { name: "Denver", zone: "America/Denver" },
  MEX: { name: "Mexico City", zone: "America/Mexico_City" },
  CHI: { name: "Chicago", zone: "America/Chicago" },
  NYC: { name: "New York", zone: "America/New_York" },
  SCL: { name: "Santiago", zone: "America/Santiago" },
  YHZ: { name: "Halifax", zone: "America/Halifax" },
  YYT: { name: "St. John's", zone: "America/St_Johns" },
  RIO: { name: "Rio de Janeiro", zone: "America/Sao_Paulo" },
  FEN: { name: "Fernando de Noronha", zone: "America/Noronha" },
  RAI: { name: "Praia", zone: "Atlantic/Cape_Verde" },
  UTC: { name: "Universal time", zone: "UTC" },
  LIS: { name: "Lisbon", zone: "Europe/Lisbon" },
  LON: { name: "London", zone: "Europe/London" },
  MAD: { name: "Madrid", zone: "Europe/Madrid" },
  PAR: { name: "Paris", zone: "Europe/Paris" },
  ROM: { name: "Rome", zone: "Europe/Rome" },
  BER: { name: "Berlin", zone: "Europe/Berlin" },
  STO: { name: "Stockholm", zone: "Europe/Stockholm" },
  ATH: { name: "Athens", zone: "Europe/Athens" },
  CAI: { name: "Cairo", zone: "Africa/Cairo" },
  JRS: { name: "Jerusalem", zone: "Asia/Jerusalem" },
  MOW: { name: "Moscow", zone: "Europe/Moscow" },
  JED: { name: "Jeddah", zone: "Asia/Riyadh" },
  THR: { name: "Tehran", zone: "Asia/Tehran" },
  DXB: { name: "Dubai", zone: "Asia/Dubai" },
  KBL: { name: "Kabul", zone: "Asia/Kabul" },
  KHI: { name: "Karachi", zone: "Asia/Karachi" },
  DEL: { name: "Delhi", zone: "Asia/Kolkata" },
  KTM: { name: "Kathmandu", zone: "Asia/Kathmandu" },
  DAC: { name: "Dhaka", zone: "Asia/Dhaka" },
  RGN: { name: "Yangon", zone: "Asia/Yangon" },
  BKK: { name: "Bangkok", zone: "Asia/Bangkok" },
  SIN: { name: "Singapore", zone: "Asia/Singapore" },
  HKG: { name: "Hong Kong", zone: "Asia/Hong_Kong" },
  BJS: { name: "Beijing", zone: "Asia/Shanghai" },
  TPE: { name: "Taipei", zone: "Asia/Taipei" },
  SEL: { name: "Seoul", zone: "Asia/Seoul" },
  TYO: { name: "Tokyo", zone: "Asia/Tokyo" },
  ADL: { name: "Adelaide", zone: "Australia/Adelaide" },
  GUM: { name: "Guam", zone: "Pacific/Guam" },
  SYD: { name: "Sydney", zone: "Australia/Sydney" },
  NOU: { name: "Noumea", zone: "Pacific/Noumea" },
  WLG: { name: "Wellington", zone: "Pacific/Auckland" },
} as const satisfies Record<string, { name: string; zone: string }>;
export type CityCode = keyof typeof WORLD_CITIES;
export const cityCodes = Object.keys(WORLD_CITIES) as [CityCode, ...CityCode[]];

/** One of the city slots of a clock: a city, or `off` to skip the slot. */
export const citySlots = ["off", ...cityCodes] as const;
export type CitySlot = (typeof citySlots)[number];
