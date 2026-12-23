import { App } from "@display-hub/studio";
import { createRoot } from "react-dom/client";
import { createApi } from "./api.ts";
import "./styles.css";
import { WifiSetup } from "./WifiSetup.tsx";

createRoot(document.getElementById("root")!).render(<App api={createApi(window.displayHub)} extras={{ wifiSetup: <WifiSetup /> }} />);
