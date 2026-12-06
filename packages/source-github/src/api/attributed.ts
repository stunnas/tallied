// The commits GitHub attributes to the user on a repo's default branch: those whose author email is one the user has
// verified on their account, the same attribution GitHub's own contribution graph uses. The git count (git/count.ts)
// takes them as the user's, so TALLIED_EMAILS is needed only for addresses GitHub doesn't link to the account and for
// co-authors: only commits whose author GitHub links to the user are kept, whatever else GitHub's filter returns.
//
// It reads `history(author: {id})`, the default branch's commits by that author, the branch the clone's HEAD reads,
// 100 to a query. Only commit IDs and the author's account ID come back: no email, name or message. Checked on
// 2026-12-05 against the user's own 39 repos: the filter found the same 1,099 commits as reading every commit's author
// account, in 42 queries.

import type { Client } from "./client.ts";
import { query, SourceError } from "./errors.ts";

const ATTRIBUTED_QUERY = `query Attributed($repo: ID!, $user: ID!, $cursor: String) {
  node(id: $repo) {
    ... on Repository {
      defaultBranchRef {
        target {
          ... on Commit {
            history(first: 100, after: $cursor, author: { id: $user }) {
              pageInfo { hasNextPage endCursor }
              nodes { oid author { user { id } } }
            }
          }
        }
      }
    }
  }
}`;

interface AttributedAnswer {
  node: {
    defaultBranchRef?: {
      target?: {
        history?: {
          pageInfo: { hasNextPage: boolean; endCursor: string | null };
          nodes: { oid: string; author?: { user?: { id?: string } | null } | null }[];
        };
      } | null;
    } | null;
  } | null;
}

/**
 * The full SHAs of the default branch's commits GitHub attributes to `userId` (a GraphQL node ID) in the repo `repoId`.
 * A repo with no default branch has none. A repo GitHub doesn't return, or an answer of another shape, stops the read
 * rather than count the user's commits short.
 */
export async function attributedCommits(
  client: Client,
  label: string,
  repoId: string,
  userId: string,
): Promise<Set<string>> {
  const shas = new Set<string>();
  let cursor: string | null = null;
  for (;;) {
    const variables: Record<string, string | null> = { repo: repoId, user: userId, cursor };
    const data: AttributedAnswer = await query(label, () =>
      client.graphql<AttributedAnswer>(ATTRIBUTED_QUERY, variables),
    );
    if (data.node === null) throw new SourceError(`source ${label}: GitHub didn't return a repo for its commits`);
    const branch = data.node.defaultBranchRef;
    if (branch === null) return shas;
    const history = branch?.target?.history;
    if (
      history === undefined ||
      !Array.isArray(history.nodes) ||
      typeof history.pageInfo?.hasNextPage !== "boolean" ||
      (history.pageInfo.endCursor !== null && typeof history.pageInfo.endCursor !== "string")
    )
      throw new SourceError(`source ${label}: GitHub's answer for a repo's commits was malformed`);
    for (const { oid, author } of history.nodes) {
      if (typeof oid !== "string" || !/^[0-9a-f]{40}$/.test(oid))
        throw new SourceError(`source ${label}: GitHub's answer for a repo's commits was malformed`);
      if (author?.user?.id === userId) shas.add(oid);
    }
    if (!history.pageInfo.hasNextPage) return shas;
    if (history.pageInfo.endCursor === null || history.pageInfo.endCursor === cursor)
      throw new SourceError(`source ${label}: GitHub's answer for a repo's commits was malformed`);
    cursor = history.pageInfo.endCursor;
  }
}
