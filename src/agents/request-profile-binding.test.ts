import { describe, expect, it } from "vitest";
import { resolveForwardedProfileBinding } from "./request-profile-binding.js";

describe("resolveForwardedProfileBinding", () => {
  it("keeps user-selected profiles on the same provider", () => {
    expect(
      resolveForwardedProfileBinding({
        provider: "google",
        primaryProvider: "google",
        profileId: "google:backup",
        profileIdSource: "user",
      }),
    ).toEqual({
      profileId: "google:backup",
      profileIdSource: "user",
    });
  });

  it("drops auto-selected profiles so the next request can rotate again", () => {
    expect(
      resolveForwardedProfileBinding({
        provider: "google",
        primaryProvider: "google",
        profileId: "google:backup",
        profileIdSource: "auto",
      }),
    ).toEqual({
      profileId: undefined,
      profileIdSource: undefined,
    });
  });

  it("drops profiles when provider scope changes", () => {
    expect(
      resolveForwardedProfileBinding({
        provider: "anthropic",
        primaryProvider: "google",
        profileId: "google:backup",
        profileIdSource: "user",
      }),
    ).toEqual({
      profileId: undefined,
      profileIdSource: undefined,
    });
  });
});
