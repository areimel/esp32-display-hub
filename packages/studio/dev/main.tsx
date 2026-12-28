import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App, createMockApi } from "../src/index.ts";
import "../src/styles.css";

const api = createMockApi();
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App
      api={api}
      extras={{ boardSetup: () => <p className="text-sm text-muted-foreground">Sample data. The code for pairing is 123456.</p> }}
    />
  </StrictMode>,
);
