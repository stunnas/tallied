// A source's read errors. Each names the source by its label from the public config and says what failed, never a
// repo, an owner or GitHub's own message.

import { ClientError, describeErrors, type GraphqlAnswer } from "./client.ts";

export class SourceError extends Error {
  override readonly name = "SourceError";
}

/** Runs a call, turning a client failure into one that names the source. */
export async function guarded<T>(label: string, call: () => Promise<T>): Promise<T> {
  try {
    return await call();
  } catch (error) {
    if (error instanceof ClientError) throw new SourceError(`source ${label}: ${error.message}`);
    throw error;
  }
}

/**
 * A GraphQL query's data, after checking the errors GitHub sent with it. Only the listed error types are accepted
 * (NOT_FOUND for a lookup of something the token can't see); any other error, such as FORBIDDEN on a page of results,
 * fails the read rather than leave the results short.
 */
export async function query<T>(
  label: string,
  call: () => Promise<GraphqlAnswer<T>>,
  allowed: readonly string[] = [],
): Promise<T> {
  const answer = await guarded(label, call);
  const refused = answer.errors.filter((error) => !allowed.includes(error.type ?? ""));
  if (refused.length > 0) throw new SourceError(`source ${label}: a GraphQL query failed: ${describeErrors(refused)}`);
  return answer.data;
}
