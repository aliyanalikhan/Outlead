import "server-only";

const BASE = "https://api.explee.com/public/api/v1";

/** `charged` is false only when the provider certainly did not bill the request. */
export class ProviderError extends Error {
  constructor(
    message: string,
    readonly maybeCharged: boolean,
    readonly status?: number,
  ) {
    super(message);
  }
}

/** The only place that talks to Explee. The key never reaches the browser. */
export async function explee<T>(
  path: string,
  body?: unknown,
  method = body === undefined ? "GET" : "POST",
  timeoutMs = 50_000,
  headers: Record<string, string> = {},
): Promise<T> {
  const key = process.env.EXPLEE_API_KEY;
  if (!key) throw new ProviderError("EXPLEE_API_KEY is not set", false);
  const url = BASE + path;
  if (new URL(url).href !== url) throw new ProviderError("refused path", false);
  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers: { ...headers, "X-API-Key": key, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      redirect: "error",
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    throw new ProviderError(`${path}: ${error instanceof Error ? error.name : "network error"}`, true);
  }
  // A 4xx is a refused request. A 5xx may have done the work first.
  if (!response.ok) {
    // The reason for a refusal is only in the body. Server log only, never shown to a customer.
    if (response.status === 422 || response.status === 409) {
      console.error(`Provider refusal ${path}: ${(await response.text().catch(() => "")).slice(0, 500)}`);
    }
    throw new ProviderError(`${path}: ${response.status}`, response.status >= 500, response.status);
  }
  try {
    return (await response.json()) as T;
  } catch {
    throw new ProviderError(`${path}: unreadable response`, true);
  }
}
