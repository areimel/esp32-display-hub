#pragma once
// WMO weather interpretation codes as used by Open-Meteo. Pure.
#include <stdint.h>

namespace weather {

enum class Icon : uint8_t {
  Clear, PartlyCloudy, Cloudy, Fog, Drizzle, Rain, Snow, Showers, Thunder, Unknown
};

inline Icon iconFor(int code) {
  switch (code) {
    case 0: case 1: return Icon::Clear;
    case 2: return Icon::PartlyCloudy;
    case 3: return Icon::Cloudy;
    case 45: case 48: return Icon::Fog;
    case 51: case 53: case 55: case 56: case 57: return Icon::Drizzle;
    case 61: case 63: case 65: case 66: case 67: return Icon::Rain;
    case 71: case 73: case 75: case 77: case 85: case 86: return Icon::Snow;
    case 80: case 81: case 82: return Icon::Showers;
    case 95: case 96: case 99: return Icon::Thunder;
    default: return Icon::Unknown;
  }
}

// Short uppercase ASCII, at most 12 characters.
inline const char* labelFor(int code) {
  switch (code) {
    case 0: return "CLEAR";
    case 1: return "MOSTLY CLEAR";
    case 2: return "PART CLOUDY";
    case 3: return "OVERCAST";
    case 45: case 48: return "FOG";
    case 51: case 53: case 55: return "DRIZZLE";
    case 56: case 57: return "FRZ DRIZZLE";
    case 61: return "LIGHT RAIN";
    case 63: return "RAIN";
    case 65: return "HEAVY RAIN";
    case 66: case 67: return "FRZ RAIN";
    case 71: case 73: return "SNOW";
    case 75: return "HEAVY SNOW";
    case 77: return "SNOW GRAINS";
    case 80: case 81: return "SHOWERS";
    case 82: return "HVY SHOWERS";
    case 85: case 86: return "SNOW SHOWERS";
    case 95: return "THUNDER";
    case 96: case 99: return "THUNDER HAIL";
    default: return "UNKNOWN";
  }
}

}  // namespace weather
