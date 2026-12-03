import { ApiError } from "./apiError.js";

export const MIN_PROFILE_COMPLETENESS_FOR_SWIPING = 60;

export function assertProfileCanSwipe(user, minimum = MIN_PROFILE_COMPLETENESS_FOR_SWIPING) {
  if ((user?.completeness ?? 0) < minimum) {
    throw new ApiError(
      403,
      "PROFILE_INCOMPLETE",
      `Complete at least ${minimum}% of your profile before swiping.`
    );
  }
}
