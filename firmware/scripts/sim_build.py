"""PlatformIO pre-script for env:sim (host build of the display code).

M5GFX's library.json compiles every file under its src/, including M5GFX.cpp,
which needs SDL or hardware. The build middleware below drops just that file
from whichever builder owns it, so the stock `m5stack/M5GFX` package from
lib_deps is used unmodified: no copied sources, no symlinks into .pio.
(It must be a `pre:` script: library builders clone the environment before
`post:` scripts run.)
"""
Import("env")  # noqa: F821 -- provided by PlatformIO/SCons


def skip_panel_autodetect(node):
    return None if node.name == "M5GFX.cpp" else node


env.AddBuildMiddleware(skip_panel_autodetect, "*/M5GFX/src/M5GFX.cpp")  # noqa: F821

# Force-include the stand-in M5GFX.h in C++ only (the library also has .c files).
env.Append(CXXFLAGS=["-include", "$PROJECT_DIR/sim/include/M5GFX.h"])  # noqa: F821
