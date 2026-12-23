import { App } from "@display-hub/studio";
import { createRoot } from "react-dom/client";
import { createApi } from "./api.ts";
import { CliSettings } from "./CliSettings.tsx";
import "./styles.css";
import { WifiSetup } from "./WifiSetup.tsx";

// The rows only this app has, below the studio's own settings.
const settings = (
  <>
    <CliSettings />
    {/* A "Saved networks" row goes here. */}
  </>
);

createRoot(document.getElementById("root")!).render(<App api={createApi(window.displayHub)} extras={{ wifiSetup: <WifiSetup />, settings }} />);
