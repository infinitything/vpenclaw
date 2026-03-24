import { describe, expect, it } from "vitest";
import { validateConfigObject } from "./config.js";

describe("auth.requestPacing config", () => {
  it("accepts request pacing overrides", () => {
    const result = validateConfigObject({
      auth: {
        requestPacing: {
          maxRequestsPerWindow: 10,
          windowSeconds: 30,
        },
      },
    });

    expect(result.ok).toBe(true);
  });

  it("rejects non-positive request pacing values", () => {
    const result = validateConfigObject({
      auth: {
        requestPacing: {
          maxRequestsPerWindow: 0,
        },
      },
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issues).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            path: "auth.requestPacing.maxRequestsPerWindow",
          }),
        ]),
      );
    }
  });
});
