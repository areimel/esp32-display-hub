// Host screenshot tool: renders the hub's screens with the unmodified Display and drawHub code
// and writes PNGs (arguments: sim/include/PngScreen.h). "status" is what an idle, ready display
// shows.
#include "include/PngScreen.h"
#include "HubView.h"
#include "generated_config.h"

int main(int argc, char** argv) {
  SimRun sim;
  if (!sim.begin(argc, argv)) return 2;

  HubModel m;
  snprintf(m.id, sizeof m.id, "02d15b000001");
  snprintf(m.ip, sizeof m.ip, "192.168.1.42");
  snprintf(m.code, sizeof m.code, "004217");
  m.battery = 87;

  const auto hub = [&](const char* name, HubScreen screen) {
    m.screen = screen;
    sim.shot(name, [&] { drawHub(sim.display, m); });
  };
  sim.shot("splash", [&] { sim.display.splash(AppConfig::PROJECT_NAME, FIRMWARE_VERSION); });
  hub("status", HubScreen::Waiting);
  hub("setup", HubScreen::Setup);
  hub("connecting", HubScreen::Connecting);
  hub("pairing", HubScreen::Pairing);
  hub("identify", HubScreen::Identify);
  hub("updating", HubScreen::Updating);
  sim.shot("hold", [&] { sim.display.holdProgress("PAIRING", 1500, false); });
  sim.shot("fatal", [&] { sim.display.fatal("Example fault message: display self-test"); });
  return sim.screen.ok ? 0 : 1;
}
