// The error for a problem the person running the command has to fix, which main prints as it is.

/**
 * Thrown for a problem the person has to fix; the message says how. `retry` says whether running the command again,
 * once it's fixed, carries on from where it stopped (false for a refusal that another run won't change).
 */
export class SetupError extends Error {
  readonly retry: boolean;
  constructor(message: string, retry = true) {
    super(message);
    this.retry = retry;
  }
}
