import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App, createMockApi, MOCK_PAIR_CODE } from "@display-hub/studio";
import { followTheme } from "./systemBars.ts";
import "@display-hub/studio/styles.css";
import "./mobile.css";

followTheme();
const api = createMockApi();
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <div className="shell">
      <p role="note" className="border-b bg-card px-3 py-1.5 text-center text-xs text-muted-foreground">
        Sample data: this preview does not control displays yet
      </p>
      <div className="shell-app">
        <App
          api={api}
          extras={{ boardSetup: () => <p className="text-sm text-muted-foreground">Not available in this preview. To try pairing a sample display, use the code {MOCK_PAIR_CODE}.</p> }}
        />
      </div>
    </div>
  </StrictMode>,
);
