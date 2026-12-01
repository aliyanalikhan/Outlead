import "server-only";
import { Environment, Paddle } from "@paddle/paddle-node-sdk";
import { paddleEnvironment } from "@/server/paddle-config";

/** The server-side Paddle client. The API key never leaves the server. */
export function paddleServer() {
  const environment = paddleEnvironment();
  const apiKey = process.env.PADDLE_API_KEY;
  if (!apiKey) throw new Error("PADDLE_API_KEY is not set");
  const otherEnvironment = environment === "sandbox" ? "pdl_live_" : "pdl_sdbx_";
  if (apiKey.startsWith(otherEnvironment)) {
    throw new Error(`PADDLE_API_KEY does not belong to the ${environment} environment`);
  }
  return new Paddle(apiKey, { environment: Environment[environment] });
}
