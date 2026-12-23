"""PlatformIO pre-script: validate config.yaml in PlatformIO's own Python process
and expose the board table, feature flags and generated header to the build."""
import os
import sys
from pathlib import Path

Import("env")  # noqa: F821 -- provided by PlatformIO/SCons

SIM_ENVS = ("sim", "sim-clock")

# The sim envs are host builds that still need the generated header and board macros.
if env["PIOPLATFORM"] != "native" or env["PIOENV"] in SIM_ENVS:  # noqa: F821
    project_dir = Path(env.subst("$PROJECT_DIR"))  # noqa: F821
    sys.path.insert(0, str(project_dir / "scripts"))
    from config.boards import board_defines, firmware_version, load_boards, select_board, unused_libs
    from config.core import ConfigError, Context, load_secrets
    from generate_config import generate

    sim = env["PIOENV"] in SIM_ENVS  # noqa: F821
    board_id = env.GetProjectOption("custom_board", env["PIOENV"])  # noqa: F821
    if sim:
        board_id = os.environ.get("SIM_BOARD", board_id)
    config_path = project_dir / env.GetProjectOption("custom_config", "config.yaml")  # noqa: F821
    out_dir = Path(env.subst("$BUILD_DIR")) / "generated"  # noqa: F821
    try:
        ctx = Context(board_id, select_board(load_boards(project_dir / "boards/boards.yaml"), board_id),
                      load_secrets(project_dir / "secrets.yaml"))
        features = generate(config_path, out_dir / "generated_config.h", ctx)
    except (OSError, ConfigError) as exc:
        raise SystemExit(f"Configuration error: {exc}") from exc
    for warning in ctx.warnings:
        print(f"warning: {warning}")
    version = "0.0.0-sim" if sim else firmware_version(project_dir)  # sim: fixed, so screenshots are stable
    strings, plain = board_defines(board_id, ctx.board, features, version)
    env.Append(  # noqa: F821
        CPPPATH=[str(out_dir)],
        CPPDEFINES=[(k, env.StringifyMacro(v)) for k, v in strings] + plain,  # noqa: F821
    )
    # Drop the optional libraries this board and config do not use (see unused_libs).
    section = "env:" + env["PIOENV"]  # noqa: F821
    ignored = env.GetProjectOption("lib_ignore", [])  # noqa: F821
    env.GetProjectConfig().set(section, "lib_ignore", list(ignored) + unused_libs(ctx.board, features))  # noqa: F821
