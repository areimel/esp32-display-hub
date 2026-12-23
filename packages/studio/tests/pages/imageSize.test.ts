import { expect, it } from "vitest";
import { fitWithin } from "../../src/pages/screens/imageSize.ts";

it("downscales large pictures only", () => {
  expect(fitWithin(4000, 2000)).toEqual({ w: 1024, h: 512 });
  expect(fitWithin(300, 200)).toEqual({ w: 300, h: 200 });
});
