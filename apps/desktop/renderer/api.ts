import type { HubApi, HubState } from "@display-hub/core";
import type { Bridge } from "../electron/ipc/channels.ts";
import { unwrap } from "./unwrap.ts";

/** HubApi over the preload bridge; failures arrive as readable messages and are thrown. */
export function createApi(bridge: Bridge): HubApi {
  const call = <K extends Exclude<keyof HubApi, "subscribe">>(method: K) =>
    ((...args: unknown[]) => unwrap(bridge.invoke(method, args))) as HubApi[K];
  return {
    getState: call("getState"),
    subscribe: (listener) => bridge.onState((state) => listener(state as HubState)),
    saveScreen: call("saveScreen"),
    deleteScreen: call("deleteScreen"),
    savePlaylist: call("savePlaylist"),
    deletePlaylist: call("deletePlaylist"),
    saveSettings: call("saveSettings"),
    updateDevice: call("updateDevice"),
    startPairing: call("startPairing"),
    finishPairing: call("finishPairing"),
    cancelPairing: call("cancelPairing"),
    removeDevice: call("removeDevice"),
    identifyDevice: call("identifyDevice"),
    stepDevice: call("stepDevice"),
    searchPlaces: call("searchPlaces"),
    refreshData: call("refreshData"),
  };
}
