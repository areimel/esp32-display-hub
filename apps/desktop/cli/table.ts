import type { HubApi } from "@display-hub/core";
import type { BoardSetup } from "../electron/setup/types.ts";
import type { Group } from "./command.ts";
import { displays } from "./commands/displays.ts";
import { firmware } from "./commands/firmware.ts";
import { general } from "./commands/general.ts";
import { playlists } from "./commands/playlists.ts";
import { screens } from "./commands/screens.ts";
import { settings } from "./commands/settings.ts";
import { setup } from "./commands/setup.ts";
import { wifi } from "./commands/wifi.ts";

/** Every command there is. A new group is a module and a line here. */
export const groups: Group[] = [
  general,
  displays,
  screens,
  playlists,
  settings,
  firmware,
  wifi,
  setup,
];

/** Which command makes each HubApi and BoardSetup call. A new call without a command does not type check. */
export const coverage = {
  getState: "status", saveScreen: "screens save", deleteScreen: "screens delete", savePlaylist: "playlists create",
  deletePlaylist: "playlists delete", saveSettings: "settings set", updateDevice: "displays rename",
  startPairing: "displays pair", finishPairing: "displays pair", cancelPairing: "displays pair",
  removeDevice: "displays remove", identifyDevice: "displays identify", stepDevice: "displays next",
  searchPlaces: "places", refreshData: "refresh",
  ports: "firmware ports", boards: "firmware boards", backup: "firmware backup", flash: "firmware flash",
  cancel: "firmware cancel", networks: "wifi list", saveNetwork: "wifi save", forgetNetwork: "wifi forget", wifi: "wifi setup",
} satisfies Record<Exclude<keyof HubApi, "subscribe"> | keyof BoardSetup, string>;
