import { App } from "@display-hub/studio";
import { createRoot } from "react-dom/client";
import { createApi } from "./api.ts";
import { BoardFlow } from "./board/BoardFlow.tsx";
import { SavedNetworksSettings } from "./board/SavedNetworksSettings.tsx";
import { CliSettings } from "./CliSettings.tsx";
import { createShellHost } from "./shellHost.ts";
import "./styles.css";

// The rows only this app has, below the studio's own settings.
const settings = (
  <>
    <CliSettings />
    <SavedNetworksSettings />
  </>
);

createRoot(document.getElementById("root")!).render(<App api={createApi(window.displayHub)} shell={createShellHost(window.displayHub)} extras={{ boardSetup: (help) => <BoardFlow {...help} />, settings }} />);
