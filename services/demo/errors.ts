export class DemoError extends Error {
  constructor(readonly status: number, message: string, readonly code: string, readonly field?: string) {
    super(message);
  }
}

export function invalid(field: string, message: string): never {
  throw new DemoError(422, message, "INVALID_INPUT", field);
}

export function forbidden(): never {
  throw new DemoError(403, "Your demo role cannot perform this action.", "FORBIDDEN");
}
