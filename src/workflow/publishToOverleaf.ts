import type { OverleafGitRepository } from "../overleaf/overleafGitRepository.js";

export type PublishOutcome =
  | {
      readonly status: "pushed";
      readonly commitHash: string;
      /** Undefined when the commits are in Overleaf and only the diff could not be made. */
      readonly diff: string | undefined;
      readonly report: string;
    }
  | { readonly status: "nothing-to-push" }
  | {
      readonly status: "conflict-with-collaborator";
      readonly commitHash: string;
      readonly conflictReport: string;
    }
  | { readonly status: "push-rejected"; readonly commitHash: string; readonly report: string }
  | { readonly status: "push-unconfirmed"; readonly commitHash: string; readonly report: string };

/**
 * The second half of the safety contract: commit, then re-check Overleaf immediately
 * before pushing. If a collaborator pushed while the model was editing, the local work
 * is rebased on top of theirs; if that cannot be done cleanly the push is refused and
 * the conflict is reported rather than resolved by guessing.
 *
 * Overleaf refuses force pushes and keeps one linear history per project, so a rejected
 * push is always resolved by rebasing, never by rewriting the remote.
 */
export async function publishToOverleaf(
  repository: OverleafGitRepository,
  commitMessage: string,
): Promise<PublishOutcome> {
  await repository.requireDistinctNamesOnDisk("Nothing was pushed.");
  const { committed, commitHash } = await repository.stageAllAndCommit(commitMessage);

  if (!committed) {
    const divergence = await repository.describeRemoteDivergence();
    if (divergence.commitsOnlyOnLocal === 0) {
      return { status: "nothing-to-push" };
    }
  }

  await repository.fetchRemote();
  const divergence = await repository.describeRemoteDivergence();

  if (divergence.commitsOnlyOnRemote > 0) {
    const rebase = await repository.rebaseOntoRemote();
    if (!rebase.succeeded) {
      return {
        status: "conflict-with-collaborator",
        commitHash,
        conflictReport: rebase.conflictReport,
      };
    }
  }

  const remoteBeforePush = await repository.getRemoteCommitHash();
  const push = await repository.pushToOverleaf();
  const headAfterPush = await repository.getHeadCommitHash();

  if (push.outcome !== "pushed") {
    return { status: `push-${push.outcome}`, commitHash: headAfterPush, report: push.report };
  }

  return {
    status: "pushed",
    commitHash: headAfterPush,
    // A failure here must not read as a failed push: the commits are already in Overleaf.
    diff: await repository.getDiffBetweenCommits(remoteBeforePush, headAfterPush).catch(() => undefined),
    report: push.report,
  };
}
