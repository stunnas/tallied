// Whether this run may publish widening changes. Only a new run the owner of the Tallied repo starts by hand on the
// default branch, with the workflow's "Approve waiting changes" box ticked, approves them: it publishes tallied.yml as
// it stands on that branch at that moment. A scheduled run, a run on another branch, a run someone else starts, a
// run the Actions bot starts and a re-run never approve. A re-run keeps its first attempt's commit, so it would
// approve tallied.yml as it was then, even if a setting has been narrowed since. Organization-owned Tallied repos aren't supported: no
// person is their owner, so nothing in them can be approved.

export interface ApprovalInput {
  /** GITHUB_EVENT_NAME. */
  readonly eventName: string;
  /** GITHUB_TRIGGERING_ACTOR: who started this run. */
  readonly triggeringActor: string;
  /** GITHUB_REPOSITORY_OWNER. */
  readonly repositoryOwner: string;
  /** GITHUB_REF: the ref the run was started on, such as refs/heads/main. */
  readonly ref: string;
  /** The repo's default branch, from the event payload; empty when it can't be read. */
  readonly defaultBranch: string;
  /** GITHUB_RUN_ATTEMPT: "1" for a new run, higher for a re-run. */
  readonly runAttempt: string;
  /** The `approve` input, "true" when the box was ticked. */
  readonly approveInput: string;
}

export function approvesWidening(input: ApprovalInput): boolean {
  return input.approveInput === "true" && approvalRefusal(input) === undefined;
}

/**
 * Why a ticked box doesn't approve this run, for the summary; undefined when it does, or when the box wasn't ticked.
 * The reasons are fixed text: no name from the run goes into them.
 */
export function approvalRefusal(input: ApprovalInput): string | undefined {
  if (input.approveInput !== "true") return undefined;
  if (input.eventName !== "workflow_dispatch") return "this run wasn't started by hand";
  if (input.triggeringActor === "" || input.triggeringActor.toLowerCase() !== input.repositoryOwner.toLowerCase()) {
    return "this run wasn't started by the repo's owner";
  }
  if (input.defaultBranch === "") return "the run's event payload doesn't name the default branch";
  if (input.ref !== `refs/heads/${input.defaultBranch}`) return "this run isn't on the default branch";
  if (input.runAttempt === "") return "the run's attempt number (GITHUB_RUN_ATTEMPT) isn't set";
  if (input.runAttempt !== "1") {
    return "this run is a re-run, which keeps its first attempt's tallied.yml: start a new run";
  }
  return undefined;
}

/** The default branch named in the event payload (the file at GITHUB_EVENT_PATH), or "" when it isn't there. */
export function defaultBranchOf(payload: unknown): string {
  if (typeof payload !== "object" || payload === null) return "";
  const repository = (payload as { repository?: unknown }).repository;
  if (typeof repository !== "object" || repository === null) return "";
  const branch = (repository as { default_branch?: unknown }).default_branch;
  return typeof branch === "string" ? branch : "";
}
