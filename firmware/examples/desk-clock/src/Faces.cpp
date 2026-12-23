#include "FaceKit.h"

// Tap order.
const Face kFaces[] = {kFaceDigital, kFaceAnalog, kFaceWord,   kFaceBinary,
                       kFaceWeather, kFaceStatus, kFaceAbout};
const uint8_t kFaceCount = sizeof kFaces / sizeof kFaces[0];
