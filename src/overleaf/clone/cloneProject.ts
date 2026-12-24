import { mkdir, readdir, rename, rm, rmdir } from "node:fs/promises";
import { basename, dirname, join } from "node:path";

import { runGitCommand } from "../gitCommandRunner.js";
import { isNothingAtPathError } from "../workingTree/isNothingAtPathError.js";

export interface ProjectCloneRequest {
  readonly remoteUrl: string;
  readonly repositoryDirectory: string;
  readonly overleafGitToken: string;
  readonly textOnly: boolean;
}

const CLONE_TIMEOUT_MS = 300_000;

/**
 * Clones beside the final directory and renames the finished clone into place. A computer that
 * goes to sleep or a client that quits halfway used to leave a clone with no commit in it, which
 * every later call took for the project.
 */
export async function cloneProject(request: ProjectCloneRequest): Promise<void> {
  const { remoteUrl, repositoryDirectory, overleafGitToken, textOnly } = request;
  const unfinishedClones = join(dirname(repositoryDirectory), ".cloning");
  await mkdir(unfinishedClones, { recursive: true });
  await removeUnfinishedClones(unfinishedClones, basename(repositoryDirectory));

  const unfinishedClone = join(
    unfinishedClones,
    `${basename(repositoryDirectory)}-${process.pid}-${Date.now()}`,
  );
  try {
    await runGitCommand({
      workingDirectory: unfinishedClones,
      args: [
        "clone",
        // A user's clone.defaultRemoteName would name the remote something else.
        "--origin=origin",
        // Line ends stay as Overleaf has them, whatever the user's core.autocrlf says.
        "--config=core.autocrlf=false",
        ...(textOnly ? ["--sparse"] : []),
        remoteUrl,
        unfinishedClone,
      ],
      overleafGitToken,
      timeoutMs: CLONE_TIMEOUT_MS,
    });
    await removeEmptyDirectory(repositoryDirectory);
    await rename(unfinishedClone, repositoryDirectory);
  } catch (error) {
    await rm(unfinishedClone, { recursive: true, force: true }).catch(() => undefined);
    throw error;
  }
}

/** A Git process that outlived its server may still be writing one, so a failure here is left for next time. */
async function removeUnfinishedClones(unfinishedClones: string, projectId: string): Promise<void> {
  for (const name of await readdir(unfinishedClones)) {
    if (!name.startsWith(`${projectId}-`)) continue;
    await rm(join(unfinishedClones, name), { recursive: true, force: true }).catch(() => undefined);
  }
}

async function removeEmptyDirectory(directory: string): Promise<void> {
  try {
    await rmdir(directory);
  } catch (error) {
    if (isNothingAtPathError(error)) return;
    throw new Error(
      `${directory} is not a Git clone, and it is not empty, so the project cannot be cloned there. Move it away and try again.`,
    );
  }
}
