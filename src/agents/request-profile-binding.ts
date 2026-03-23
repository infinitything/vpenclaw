export function resolveForwardedProfileBinding(params: {
  provider: string;
  primaryProvider: string;
  profileId?: string;
  profileIdSource?: "auto" | "user";
}): { profileId?: string; profileIdSource?: "auto" | "user" } {
  const sameProvider = params.provider === params.primaryProvider;
  const userLocked = params.profileIdSource === "user";
  if (!sameProvider || !userLocked || !params.profileId) {
    return {
      profileId: undefined,
      profileIdSource: undefined,
    };
  }
  return {
    profileId: params.profileId,
    profileIdSource: "user",
  };
}
