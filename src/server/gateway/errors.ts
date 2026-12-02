import "server-only";

export class NotFound extends Error {
  readonly status = 404;
  constructor() {
    super("Not found");
  }
}

export class GatewayError extends Error {}
