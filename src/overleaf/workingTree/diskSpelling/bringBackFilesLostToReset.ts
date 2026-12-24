import type { GitCommandResult } from "../../gitCommandRunner.js";

/**
 * When a co-author removes Figure1.csv from a project that has figure1.csv too, a hard reset on a
 * disk that takes the names for one deletes the file under both, and the next push would publish
 * the second deletion.
 */
export async function bringBackFilesLostToReset(
  git: (args: readonly string[]) => Promise<GitCommandResult>,
): Promise<void> {
  const lost = (await git(["ls-files", "--deleted", "-z"])).stdout.split("\0").filter(Boolean);
  if (lost.length > 0) await git(["checkout-index", "--force", "--", ...lost]);
}
