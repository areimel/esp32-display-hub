// Host screenshot tool: renders the template's screens with the unmodified
// Display and drawStatus code and writes PNGs (arguments: sim/include/PngScreen.h).
#include "include/PngScreen.h"
#include "StatusView.h"
#include "generated_config.h"

int main(int argc, char** argv) {
  SimRun sim;
  if (!sim.begin(argc, argv)) return 2;

  StatusModel m;
  m.wifi = WifiStatus::Connected;
  snprintf(m.ip, sizeof m.ip, "192.168.1.42");
  m.battery = 87;
  m.charging = false;
  snprintf(m.lastAction, sizeof m.lastAction, "A SINGLE");

  sim.shot("splash", [&] { sim.display.splash(AppConfig::PROJECT_NAME, FIRMWARE_VERSION); });
  sim.shot("status", [&] { drawStatus(sim.display, m); });
  sim.shot("hold", [&] { sim.display.holdProgress("SETTINGS", 1500, false); });
  sim.shot("fatal", [&] { sim.display.fatal("Example fault message: display self-test"); });
  return sim.screen.ok ? 0 : 1;
}
