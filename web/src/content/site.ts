import type { Family } from "../lib/boards";
import type { LineupEntry } from "../lib/lineup";
import type { BoardFacts } from "../lib/project";

const otaNote =
  "Release builds have OTA disabled. OTA is for local development builds, enabled by an ota_password in your own secrets.yaml.";

/** Generic template copy. Project identity from firmware/index.json overrides `project`. */
export const site = {
  project: {
    name: "ESP32 Starter",
    tagline: "A small, dependable starting point for ESP32 firmware.",
    description:
      "A PlatformIO and Arduino template for ESP32 boards with optional Bluetooth HID, WiFi, OTA, display and SD card modules, configured from a single YAML file and installable from the browser.",
  },
  /** Source link for forks: REPO_URL, else GitHub Actions' repository, else none. */
  repository:
    process.env.REPO_URL ||
    (process.env.GITHUB_REPOSITORY
      ? `https://github.com/${process.env.GITHUB_REPOSITORY}`
      : undefined),
  noRelease:
    "No release published yet. Build locally with pio run, or publish a release to enable browser install.",
  otaNote,
  /** Update this when more boards or behaviors have been observed on hardware. */
  hardwareNote:
    "Only three boards have been seen running this firmware. The M5Stack Stick-S3 has only been seen to boot. On one NM-TV-154 the screen, touch pad and WiFi worked, and on one NerdMiner Stick the screen, buttons, Bluetooth pairing and WiFi worked. Nothing has been observed on any other board.",
  settingsNote:
    "The installer never writes the NVS settings partition, so the layout is meant to keep stored settings across a reflash unless you choose to erase. This has not been observed.",
  /**
   * Hero devices, left to right. A board with a registered 3D device (lib/device3d/devices)
   * shows as a 3D model, at most two; set `flat: true` to opt out. The rest are flat
   * screens. One without a committed render is skipped.
   */
  lineup: [
    { id: "sticks3", label: "Stick-S3" },
    { id: "cyd2usb", label: "CYD 2-USB" },
    { id: "stopwatch", label: "StopWatch", round: true },
    { id: "x4", label: "XTEINK X4" },
  ] as LineupEntry[],
  lineupNote:
    "One status screen, laid out for each panel. The screens are simulated renders, not photos.",
  /** Added to the caption when the line-up has 3D devices; shown only once a viewer is ready. */
  lineupModelNote:
    "The 3D shells are M5Stack's published models; drag one to turn it.",
  /** Added to the caption when two or more flat screens share a scale. */
  lineupFlatNote: "The flat screens are shown to the same pixel scale.",
  /** Picker groups. Packaged boards not listed here appear under "Other boards". */
  families: [
    { title: "M5Stack", ids: ["sticks3", "stopwatch"] },
    {
      title: "Cheap Yellow Display",
      note: "These boards look alike but need different builds, and the installer cannot tell them apart. Check the USB ports and the model number on the back first.",
      ids: ["cyd", "cyd2usb", "cydusbc", "jc2432w328"],
    },
    {
      title: "NerdMiner devices",
      note: "Devices sold as NerdMiners differ inside. Match the model before you install.",
      ids: ["nmtv", "nerdstick"],
    },
    { title: "Dev boards", ids: ["esp32s3", "esp32c3", "esp32"] },
  ] as Family[],
  /** How to recognise a board, where its name is not enough. */
  boardNotes: {
    sticks3:
      "Has a battery and 8 MB of flash. A lookalike sold as a NerdMiner has no battery and needs the NerdMiner Stick build.",
    stopwatch:
      "Hardware v1.0 or v1.0.1. Newer units with a CST9217 touch chip are not supported yet.",
    cyd: "One micro-USB port and no USB-C.",
    cyd2usb: "Two ports: micro-USB and USB-C. Power the USB-C port from an A-to-C cable.",
    cydusbc:
      "USB-C only, with an ESP32-2432S028 model number. This build is a best guess for that version.",
    jc2432w328: "USB-C only, with a JC2432W328 model number.",
    nmtv: "Sold as an NMMiner or NerdMiner NM-TV 1.54-inch desk clock, with a square 240x240 screen, a touch pad on top and a CH340 USB chip. Installing replaces its licensed NMMiner firmware for good unless a full flash backup was saved first.",
    nerdstick:
      "Sold as a NerdMiner stick and looks like an M5Stack Stick-S3, but has no battery: it turns off when unplugged. It has a 320x170 screen and 16 MB of flash. The Stick-S3 build does not work on it.",
  } as Record<string, string>,
  /** What has been observed on hardware (TODO.md). Boards not listed are untested. */
  observed: {
    sticks3: "Seen to boot; nothing else checked",
    nmtv: "Screen, colours and touch pad seen working; Bluetooth not checked",
    nerdstick: "Screen, buttons, Bluetooth pairing and WiFi seen working; typing not checked",
  } as Record<string, string>,
  /** Boards the packager leaves out (installer: false), so index.json has no facts for them. */
  manualBoards: [
    {
      id: "x4",
      label: "XTEINK X4",
      chip: "ESP32-C3",
      buttons: 7,
      touchZones: 0,
      touch: false,
      display: { width: 800, height: 480, round: false, mono: true },
      sd: true,
      battery: true,
      reason:
        "This page cannot install on the X4. The installer replaces the bootloader and partition table, which is unsafe on a device that carries its maker's own layout.",
      warning:
        "Before flashing one by hand, check that its USB port is not locked and save a full 16 MB backup. Then write only the app, at 0x10000.",
      guide: "docs/flashing-and-ota.md#xteink-x4-no-web-installer",
    },
  ] as (BoardFacts & Record<"id" | "label" | "reason" | "warning" | "guide", string>)[],
  features: [
    {
      title: "One config file",
      body: "Name, Bluetooth, WiFi, display, SD card and button gestures live in config.yaml and are validated at build time.",
    },
    {
      title: "One app, many screens",
      body: "The same status screen adapts to small, round and e-ink panels. Each board's pins and capabilities come from one table.",
    },
    {
      title: "Touch as buttons",
      body: "On touch boards without buttons, the left and right halves of the screen act as two. Single, double and long presses use the same settings.",
    },
    {
      title: "Optional modules",
      body: "Bluetooth HID, WiFi with Improv provisioning, OTA, display and SD card storage are compiled in only when enabled. SD is off in the released firmware.",
    },
    {
      title: "Screens without hardware",
      body: "A simulator draws every board's screens to PNG files on your computer, so you can check a layout before you flash.",
    },
    {
      title: "Safe browser flashing",
      body: "The installer writes four images: bootloader, partition table, boot_app0 and firmware. It never writes the settings partition.",
    },
  ],
  steps: [
    "Connect your board over USB with a data cable.",
    "Choose your board, check that it matches yours, and press Install.",
    "Pick the serial port in the browser prompt and confirm.",
    "Wait for the flash to finish, then follow any WiFi or pairing prompts.",
  ],
  faq: [
    {
      q: "Which browsers work?",
      a: "Chromium-based browsers that provide Web Serial, such as Chrome, Edge and Opera. Safari and Firefox cannot flash.",
    },
    {
      q: "The port does not appear.",
      a: "Use a USB data cable, close any serial monitor, and for some boards hold BOOT while plugging in to enter download mode.",
    },
    {
      q: "Which Cheap Yellow Display do I have?",
      a: "Look at the USB ports. Micro-USB alone is the original CYD, and micro-USB with USB-C is the 2-USB. If it has only USB-C, read the model number on the back: JC2432W328 is the Guition board, and ESP32-2432S028 is the CYD USB-C.",
    },
    {
      q: "The screen is blank, or its colours are wrong.",
      a: "You may have installed the build for a similar board. Check the ports and model number, then install the matching one. If it already matches, adjust the panel settings for your board in boards/boards.yaml and rebuild; the CYD values have not been checked on hardware.",
    },
    {
      q: "Why can't I install on the XTEINK X4 here?",
      a: "The browser installer replaces the bootloader and partition table, which is unsafe on the X4. Build from source, back up the device first, and write only the app.",
    },
    {
      q: "Does the released firmware support OTA updates?",
      a: `No. ${otaNote}`,
    },
    {
      q: "How do I recover a bad flash?",
      a: "Reflash from this page and choose to erase the device (the erase option has not been tried on hardware), or run pio run -t erase followed by pio run -t upload.",
    },
    {
      q: "Bluetooth will not pair after an update.",
      a: "Forget the device in your system Bluetooth settings, then pair again.",
    },
  ],
};

export const boardNote = (id: string): string | undefined => site.boardNotes[id];
export const boardStatus = (id: string): string =>
  site.observed[id] ?? "Compiles; untested on hardware";
