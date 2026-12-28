import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.areimel.displayhub",
  appName: "Display Hub",
  webDir: "dist",
  backgroundColor: "#141310",
  // Light status and navigation bar icons, for the default dark theme. src/systemBars.ts follows a change.
  plugins: { SystemBars: { style: "DARK" } },
};

export default config;
