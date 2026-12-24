import { readdir, rm } from "node:fs/promises";

import type { GitCommandResult } from "../gitCommandRunner.js";
import { isNothingAtPathError } from "../workingTree/isNothingAtPathError.js";

/**
 * Removes a clone that was interrupted before its first commit arrived, as earlier versions
 * could leave one. Only a directory that holds nothing but .git is removed, so no work can be in it.
 */
export async function removeCloneWithoutCommits(
  repositoryDirectory: string,
  git: (args: readonly string[], options: { tolerateFailure: true }) => Promise<GitCommandResult>,
): Promise<void> {
  try {
    const entries = await readdir(repositoryDirectory);
    if (entries.length !== 1 || entries[0] !== ".git") return;
  } catch (error) {
    if (isNothingAtPathError(error)) return;
    throw error;
  }
  const { exitCode } = await git(["rev-parse", "--verify", "--quiet", "HEAD^{commit}"], {
    tolerateFailure: true,
  });
  if (exitCode === 0) return;
  const { stdout: anyCommit } = await git(["rev-list", "--all", "--max-count=1"], { tolerateFailure: true });
  if (anyCommit.trim() === "") await rm(repositoryDirectory, { recursive: true, force: true });
}
