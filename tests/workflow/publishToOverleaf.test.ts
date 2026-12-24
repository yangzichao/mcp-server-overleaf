import { expect, it } from "vitest";
import type { OverleafGitRepository } from "../../src/overleaf/overleafGitRepository.js";
import { publishToOverleaf } from "../../src/workflow/publishToOverleaf.js";

/** Only what publishing calls; the diff is the one step that fails. */
const repositoryThatCannotShowItsDiff = {
  requireDistinctNamesOnDisk: async () => undefined,
  stageAllAndCommit: async () => ({ committed: true, commitHash: "b" }),
  fetchRemote: async () => undefined,
  describeRemoteDivergence: async () => ({
    branchName: "main",
    commitsOnlyOnRemote: 0,
    commitsOnlyOnLocal: 1,
  }),
  getRemoteCommitHash: async () => "a",
  pushToOverleaf: async () => ({ outcome: "pushed", report: "" }),
  getHeadCommitHash: async () => "b",
  getDiffBetweenCommits: () => Promise.reject(new Error("stdout maxBuffer length exceeded")),
} as unknown as OverleafGitRepository;

it("reports a push as pushed when only its diff cannot be shown", async () => {
  expect(await publishToOverleaf(repositoryThatCannotShowItsDiff, "Add samples")).toEqual({
    status: "pushed",
    commitHash: "b",
    diff: undefined,
    report: "",
  });
});
