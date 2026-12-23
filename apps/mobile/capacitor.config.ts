import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.areimel.displayhub",
  appName: "Display Hub",
  webDir: "dist",
  backgroundColor: "#141310",
  // Light status and navigation bar icons: the app is always dark.
  plugins: { SystemBars: { style: "DARK" } },
};

export default config;
