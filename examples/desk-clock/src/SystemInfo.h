#pragma once
#include "Model.h"

// Fills the About face's numbers. Static values are cached on the first call;
// brightness is left for the caller.
void systemInfo(SystemView& out);
