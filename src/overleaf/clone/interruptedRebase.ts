import { rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";

import type { GitCommandResult } from "../gitCommandRunner.js";

type RunGit = (args: readonly string[], options?: { tolerateFailure?: boolean }) => Promise<GitCommandResult>;

const MARKER = "overleaf-mcp-rebasing";

async function exists(path: string): Promise<boolean> {
  return await stat(path).then(
    () => true,
    () => false,
  );
}

export async function isRebaseInProgress(repositoryDirectory: string): Promise<boolean> {
  return (
    (await exists(join(repositoryDirectory, ".git", "rebase-merge"))) ||
    (await exists(join(repositoryDirectory, ".git", "rebase-apply")))
  );
}

/**
 * Runs a rebase of this server's own, leaving a marker beside it for as long as it runs. A server
 * that is stopped in the middle leaves the marker too, and that is how the next one tells its own
 * unfinished rebase from one a person is working through by hand.
 */
export async function runMarkedRebase<T>(repositoryDirectory: string, rebase: () => Promise<T>): Promise<T> {
  const markerPath = join(repositoryDirectory, ".git", MARKER);
  await writeFile(markerPath, "", "utf8");
  const result = await rebase();
  await rm(markerPath, { force: true });
  return result;
}

/** Puts the clone back to the commits it held before the rebase; every local commit is kept. */
export async function undoInterruptedRebase(repositoryDirectory: string, git: RunGit): Promise<void> {
  const markerPath = join(repositoryDirectory, ".git", MARKER);
  if (!(await exists(markerPath))) return;
  if (await isRebaseInProgress(repositoryDirectory)) await git(["rebase", "--abort"]);
  await rm(markerPath, { force: true });
}
