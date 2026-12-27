# World Time clock faces: C-3299 and C-3437

## Intent

Two more replicas for the Clock widget, following the [C-3551](2026-12-27-c3551-face-design.md): two LCD watches with a
world map that lights the time zone being shown. They share one map, taken from a free source instead of drawn by hand.

| Ours | In the app | Source |
|---|---|---|
| C-3299 | World Time v1 | The watch with an analog dial and a map window (operation guide 3198/3299, product page, a photo from the user) |
| C-3437 | World Time v2 | The one-window watch with a blue map (product page, two photos from the user) |

Module 3437 for the second watch comes from fan and retailer pages, not from an official guide.

## What the watches show

| Part | Meaning on the watch | Here |
|---|---|---|
| Round dial (v1 only) | Home time in every mode: hour hand, split minute hand, second marker near the rim | same |
| Map | The zone of the time in the digits is dark | same |
| Row above the time | Weekday and month-day; the city code takes the weekday's place for a second | the code stays there while world time is on |
| Time row | PM, hours, minutes, smaller seconds | same, 12 or 24 h from the settings |
| MUTE, ALM, SIG | What is switched on | faint, unlit segments: we have none of these |

The guide says summer time has an indicator, but not where it sits, so it is not drawn.

## Decisions

**The user's:** a "World time" switch, off at first. Off, everything shows home time. On, the digits, date, map and city
code move through up to three chosen cities, 10 seconds each, and home is not one of them. London, Tokyo and Sydney to
start. Cities come from the watch's own table of 48, plus UTC. Map data from Natural Earth. The printed names.

**Ours, open to correction:**
- Printed text that would be untrue is replaced: "WORLD TIME", "ESP32" and "DISPLAY HUB" stand where the watches
  mention alarms, water and the battery.
- The glass fills the panel. The watch keeps its colours in both themes.
- E-ink outlines the land, fills the zone, hides seconds and moves to the next city each minute.
- World time with every city off shows home time. "Show the date" off blanks the date but keeps the city code.
- New libraries get both screens with world time off; existing libraries do not change.

## Approaches

**The map**
- **A. Natural Earth countries combined with its time zones (chosen).** Public domain, and the bands cut through large
  countries as on the watches. The zones date from 2012, so the script corrects those that changed.
- **B. A ready-made SVG with one path per country.** Less work, but all of Russia or Australia would light at once.

**The cycle**
- **A. The city follows from the clock (chosen).** `floor(now / 10 s) % count`: no stored state, and the preview and
  every display agree.
- **B. The engine counts steps for each display.** More state to keep, for the same picture.

**The city options**
- **A. Three separate options, `city1` to `city3` (chosen).** Matches the watch's presets and works with
  `dhub screens set --option` as it is.
- **B. A list.** Needs a list editor and a new option syntax in `dhub`.

## Structure

- `packages/core/src/model/cities.ts`: the cities, each with its code, name and IANA zone. Offsets and summer time come from
  the runtime. `CLOCK_FACES` gains a `world` flag for faces that can show other cities.
- `packages/studio/src/render/widgets/clock/worldTime.ts`: which city is shown now, its time and its standard offset.
- `replicas/shared/`: the map, the printed text and window shapes, the time row and the LCD segments.
- `replicas/c3299/` and `replicas/c3437/`: one folder each.
- `packages/studio/scripts/worldmap.mjs`: rebuilds the map data. Run by hand; the result is committed.

The map lights by standard offset, so a zone does not move when summer time starts. The protocol does not change.

## Layouts

Square boxes follow each watch. Wide boxes (1.4 times as wide as high, or more) put the dial or map beside the time. Tall
boxes (under 0.8) stack the parts with the time last. Small boxes drop the printed labels first, then the status window,
then the dial or map. The time is always there.

## Not included

Alarms, timer, stopwatch, mute and backlight; a longer city list; changes to existing libraries.
How the faces look and redraw on real hardware is pending.
