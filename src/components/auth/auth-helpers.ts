export const SERVER_FAILURE =
  "Something went wrong on our side. Please try again in a moment. If it keeps happening, email business@designkhan.com.";

export type AuthContext = "login" | "signup" | "email" | "reset";

export function authErrorMessage(error: { status?: number; code?: string }, context: AuthContext) {
  if (error.status === 429) {
    return context === "email"
      ? "You've requested several emails. Please wait a few minutes before trying again."
      : "Too many failed attempts. Please wait a few minutes and try again.";
  }
  switch (error.code) {
    case "PASSWORD_COMPROMISED":
      return "This password has appeared in a known data breach. Please choose a different one.";
    case "PASSWORD_TOO_SHORT":
      return "Use at least 8 characters.";
    case "INVALID_EMAIL_OR_PASSWORD":
      return "Incorrect email or password.";
    default:
      return SERVER_FAILURE;
  }
}

/** Only a path on this site may follow login. */
export function safeNextPath(next: unknown) {
  if (typeof next !== "string" || !next.startsWith("/")) return "/app";
  // Resolving catches "//host", "/\\host" and tab or newline tricks that browsers normalise.
  const url = new URL(next, "http://same.invalid");
  const offSite = url.origin !== "http://same.invalid" || url.pathname.startsWith("//");
  return offSite ? "/app" : next;
}
