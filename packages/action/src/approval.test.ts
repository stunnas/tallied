import { describe, expect, test } from "bun:test";
import { type ApprovalInput, approvalRefusal, approvesWidening, defaultBranchOf } from "./approval.ts";

const BY_HAND: ApprovalInput = {
  eventName: "workflow_dispatch",
  triggeringActor: "octo-cat",
  repositoryOwner: "octo-cat",
  ref: "refs/heads/main",
  defaultBranch: "main",
  runAttempt: "1",
  approveInput: "true",
};

describe("approvesWidening", () => {
  test("the owner, by hand, on the default branch, with the box ticked", () => {
    expect(approvesWidening(BY_HAND)).toBe(true);
    expect(approvesWidening({ ...BY_HAND, triggeringActor: "Octo-Cat" })).toBe(true);
  });

  test.each<[string, Partial<ApprovalInput>]>([
    ["a scheduled run", { eventName: "schedule" }],
    ["a push", { eventName: "push" }],
    ["the box left unticked", { approveInput: "false" }],
    ["no approve input at all", { approveInput: "" }],
    ["someone other than the owner", { triggeringActor: "someone-else" }],
    ["the Actions bot", { triggeringActor: "github-actions[bot]" }],
    ["no actor", { triggeringActor: "", repositoryOwner: "" }],
    ["another branch", { ref: "refs/heads/try-something" }],
    ["a tag", { ref: "refs/tags/main" }],
    ["a branch whose name only ends like the default", { ref: "refs/heads/not-main" }],
    ["an unknown default branch", { defaultBranch: "" }],
    ["a re-run", { runAttempt: "2" }],
    ["an unknown attempt", { runAttempt: "" }],
    ["an attempt that isn't exactly 1", { runAttempt: "01" }],
  ])("not %s", (_name, change) => {
    expect(approvesWidening({ ...BY_HAND, ...change })).toBe(false);
  });
});

describe("approvalRefusal says why a ticked box didn't approve", () => {
  test.each<[Partial<ApprovalInput>, string | undefined]>([
    [{}, undefined],
    [{ approveInput: "false", eventName: "schedule" }, undefined],
    [{ eventName: "schedule" }, "this run wasn't started by hand"],
    [{ triggeringActor: "someone-else" }, "this run wasn't started by the repo's owner"],
    [{ defaultBranch: "" }, "the run's event payload doesn't name the default branch"],
    [{ ref: "refs/heads/try" }, "this run isn't on the default branch"],
    [{ runAttempt: "" }, "the run's attempt number (GITHUB_RUN_ATTEMPT) isn't set"],
    [{ runAttempt: "2" }, "this run is a re-run, which keeps its first attempt's tallied.yml: start a new run"],
  ])("%j", (change, reason) => {
    expect(approvalRefusal({ ...BY_HAND, ...change })).toBe(reason);
  });
});

describe("defaultBranchOf", () => {
  test("reads repository.default_branch from the event payload", () => {
    expect(defaultBranchOf({ repository: { default_branch: "main" } })).toBe("main");
  });

  test.each([null, "main", {}, { repository: null }, { repository: { default_branch: 3 } }])(
    "gives nothing for %j",
    (payload) => {
      expect(defaultBranchOf(payload)).toBe("");
    },
  );
});
