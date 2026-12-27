// Which standard UTC offset (no daylight saving) each piece of land shows.
// The time zone shapes date from 2012, so they are corrected here to the rules of the end of 2026.

const YEAR = 2027; // the first full year under the changes of 2026

function offsetAt(zone, month) {
  const date = new Date(Date.UTC(YEAR, month, 1, 12));
  const format = new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: "longOffset" });
  const name = format.formatToParts(date).find((part) => part.type === "timeZoneName").value;
  const match = /GMT([+-])(\d\d):(\d\d)/.exec(name);
  return match ? (match[1] === "-" ? -1 : 1) * (Number(match[2]) * 60 + Number(match[3])) : 0;
}
/** The standard offset in minutes: the smaller of 1 January and 1 July. */
export const standardOffset = (zone) => Math.min(offsetAt(zone, 0), offsetAt(zone, 6));

// Countries with several zones keep their pieces. City points (lon, lat) check them after the build.
export const MULTI = new Set(["US", "CA", "BR", "AU", "MX", "ID", "MN", "CD", "RU", "GL", "FR", "CL"]);
export const CHECKS = {
  US: ["America/New_York -75 41", "America/Chicago -87.6 41.9", "America/Denver -105 39.7", "America/Los_Angeles -118.2 34.1", "America/Anchorage -150 61.2", "Pacific/Honolulu -155.5 19.6"],
  CA: ["America/Vancouver -122 49.5", "America/Edmonton -113.5 53.5", "America/Winnipeg -97 50", "America/Toronto -79.4 44", "America/Halifax -63.6 45", "America/St_Johns -55 48.8", "America/Whitehorse -135 60.7", "America/Regina -104.6 50.4", "America/Yellowknife -114.4 62.6", "America/Edmonton -112.8 50"],
  BR: ["America/Sao_Paulo -46.6 -23.5", "America/Manaus -60 -3.1", "America/Rio_Branco -69 -9.5"],
  AU: ["Australia/Perth 116 -32", "Australia/Adelaide 138.6 -34.5", "Australia/Darwin 131 -13", "Australia/Sydney 150.5 -33.8", "Australia/Brisbane 152.5 -27.5"],
  MX: ["America/Mexico_City -99.1 19.4", "America/Tijuana -116 31", "America/Hermosillo -110.9 29", "America/Chihuahua -106 28.6", "America/Cancun -87.5 19.5"],
  ID: ["Asia/Jakarta 107 -6.8", "Asia/Makassar 120 -3", "Asia/Jayapura 139 -4"],
  MN: ["Asia/Ulaanbaatar 107 47.9", "Asia/Hovd 92 48"],
  CD: ["Africa/Kinshasa 16 -4.6", "Africa/Lubumbashi 27.4 -11"],
  RU: ["Europe/Kaliningrad 21 54.7", "Europe/Moscow 37.6 55.7", "Europe/Samara 50.2 53.2", "Asia/Yekaterinburg 60.6 56.8", "Asia/Omsk 73.4 55", "Asia/Novosibirsk 82.9 55", "Asia/Krasnoyarsk 92.9 56", "Asia/Irkutsk 104.3 52.3", "Asia/Yakutsk 129.7 62", "Asia/Vladivostok 133 44", "Asia/Magadan 150.8 60.5", "Asia/Kamchatka 159 55"],
  GL: ["America/Nuuk -48 64"],
  FR: ["Europe/Paris 2.3 48.8", "America/Cayenne -53 4"],
  CL: ["America/Santiago -70.7 -33.4", "America/Punta_Arenas -71.5 -52.5"],
};

/** 2012 zone hours to today's minutes, inside the multi-zone countries. */
export function corrected(country, hours) {
  // Russia: clocks went back one hour in 2014, except in the far east (see REGION_FIXES).
  if (country === "RU") return (hours - 1) * 60;
  if (country === "GL" && (hours === -3 || hours === -1)) return -120; // moved to -2 in 2023 and 2024
  if (country === "CA" && hours === -8) return -420; // British Columbia stopped changing its clocks in 2026
  if (country === "AU" && hours === 8.75) return 480; // Eucla is too small to show
  return Math.round(hours * 60);
}

// Regions that changed or that the 2012 shapes miss: [country, west, south, east, north, minutes].
export const REGION_FIXES = [
  ["MX", -109, 26, -103.3, 31.9, -360], // Chihuahua, dropped daylight saving on central time (2022)
  ["MX", -89.4, 17.8, -86.5, 21.7, -300], // Quintana Roo, -5 since 2015
  ["CA", -141.1, 60, -136.4, 70, -420], // Yukon, -7 all year since 2020
  ["CA", -136.4, 60, -130, 65.5, -420], // Yukon, south-east
  ["CA", -120, 53.8, -110, 60, -360], // Alberta, -6 all year since 2026
  ["CA", -116, 49, -110, 53.8, -360], // Alberta, south of the bend in its border
  ["CA", -136.4, 65.5, -130, 70, -360], // Northwest Territories, the same change
  ["CA", -130, 60, -110, 66, -360],
  ["CA", -130, 66, -120.6, 70, -360],
  ["CA", -110, 60, -102, 64.2, -360],
  ["CA", -101.4, 49, -95.15, 60, -300], // Manitoba, -5 all year since 2026
  ["CA", -95.15, 53, -91, 60, -300], // Manitoba, east of Lake Winnipeg
  ["CL", -76, -56, -66, -48.5, -180], // Magallanes, -3 all year since 2017
  ["RU", 47.5, 51.8, 53, 54.8, 240], // Samara, +4
  ["RU", 155, 50, 180, 72, 720], // Kamchatka and Chukotka stayed on +12
  ["BR", -74.1, -11.2, -66.8, -6.8, -300], // Acre, back on -5 since 2013
  ["RU", 75.5, 49, 89, 61, 420], // Novosibirsk, Tomsk and Altai, +7 since 2016
];

// The main zone of countries whose other zones are too small or too far away to draw.
const MAIN_ZONE = {
  AR: "America/Argentina/Buenos_Aires", CN: "Asia/Shanghai", CY: "Asia/Nicosia", DE: "Europe/Berlin",
  EC: "America/Guayaquil", ES: "Europe/Madrid", KZ: "Asia/Almaty", MY: "Asia/Kuala_Lumpur",
  NZ: "Pacific/Auckland", PG: "Pacific/Port_Moresby", PS: "Asia/Gaza", PT: "Europe/Lisbon",
  UA: "Europe/Kyiv", UZ: "Asia/Tashkent",
  // Places the Intl country list does not know.
  CYN: "Asia/Nicosia", SOL: "Africa/Mogadishu", XK: "Europe/Belgrade", TF: "Indian/Kerguelen",
};

/** The one offset of a country that is not split. */
export function countryOffset(country) {
  if (MAIN_ZONE[country]) return standardOffset(MAIN_ZONE[country]);
  const locale = new Intl.Locale("und", { region: country });
  const zones = locale.getTimeZones?.() ?? locale.timeZones ?? [];
  const offsets = [...new Set(zones.map(standardOffset))];
  if (offsets.length !== 1) throw new Error(`Add a main zone for ${country} (${offsets.join(", ") || "no zones"})`);
  return offsets[0];
}

// Places too small for the country shapes: [code, lon, lat, minutes], drawn as small squares.
export const MARKS = [
  ["AS", -170.7, -14.3, -660], ["WS", -172.3, -13.6, 780], ["CV", -23.6, 15.1, -60],
  ["BR", -32.4, -3.9, -120], ["SG", 103.8, 1.3, 480], ["HK", 114.2, 22.3, 480],
  ["GU", 144.8, 13.5, 600], ["MU", 57.5, -20.3, 240],
];
