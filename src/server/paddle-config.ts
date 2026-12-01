import "server-only";

const TOKEN_PREFIX = { sandbox: "test_", production: "live_" } as const;

/** No defaults: a missing or mismatched setting must never reach the wrong Paddle account. */
export function paddleEnvironment() {
  const environment = process.env.PADDLE_ENVIRONMENT;
  if (environment !== "sandbox" && environment !== "production") {
    throw new Error('PADDLE_ENVIRONMENT must be set to "sandbox" or "production"');
  }
  return environment as keyof typeof TOKEN_PREFIX;
}

/** Settings that are safe to send to the browser. */
export function paddleConfig() {
  const environment = paddleEnvironment();
  const token = process.env.PADDLE_CLIENT_TOKEN;
  if (!token?.startsWith(TOKEN_PREFIX[environment])) {
    throw new Error(
      `PADDLE_CLIENT_TOKEN must be a ${environment} client-side token (starts with ${TOKEN_PREFIX[environment]})`,
    );
  }
  return { environment, token };
}
