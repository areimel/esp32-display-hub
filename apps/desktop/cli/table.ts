import type { HubApi } from "@display-hub/core";
import type { Group } from "./command.ts";
import { displays } from "./commands/displays.ts";
import { general } from "./commands/general.ts";
import { playlists } from "./commands/playlists.ts";
import { screens } from "./commands/screens.ts";
import { settings } from "./commands/settings.ts";

/** Every command there is. A new group is a module and a line here. */
export const groups: Group[] = [
  general,
  displays,
  screens,
  playlists,
  settings,
];

/** Which command makes each HubApi call. A new call without a command does not type check. */
export const coverage = {
  getState: "status", saveScreen: "screens save", deleteScreen: "screens delete", savePlaylist: "playlists create",
  deletePlaylist: "playlists delete", saveSettings: "settings set", updateDevice: "displays rename",
  startPairing: "displays pair", finishPairing: "displays pair", cancelPairing: "displays pair",
  removeDevice: "displays remove", identifyDevice: "displays identify", stepDevice: "displays next",
  searchPlaces: "places", refreshData: "refresh",
} satisfies Record<Exclude<keyof HubApi, "subscribe">, string>;
