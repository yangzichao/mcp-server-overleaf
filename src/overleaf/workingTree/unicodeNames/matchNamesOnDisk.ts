import { rename } from "node:fs/promises";
import { join } from "node:path";

import { keepCloneSettings } from "../../clone/cloneSettings.js";
import type { GitCommandResult } from "../../gitCommandRunner.js";
import { isComposed } from "./spellAsInProject.js";

type RunGit = (args: readonly string[]) => Promise<GitCommandResult>;

async function listPaths(git: RunGit, args: readonly string[]): Promise<string[]> {
  return (await git(["ls-files", "-z", ...args])).stdout.split("\0").filter(Boolean);
}

/**
 * On macOS, Git composes every name it reads from the disk, so a tracked name whose accents are
 * separate characters looks like a new file beside the tracked one: a push publishes it twice,
 * and discarding the "new" file deletes a co-author's. A project with such a name needs that
 * turned off. Every other project keeps it on, because a file dropped in from the Finder usually
 * has such a name and should be published composed, which is what \includegraphics will ask for.
 */
export async function matchNamesOnDisk(repositoryDirectory: string, git: RunGit): Promise<void> {
  if (process.platform !== "darwin") return;
  const trackedPaths = await listPaths(git, ["--cached"]);
  const everyNameIsComposed = trackedPaths.every(isComposed);
  await keepCloneSettings(git, { "core.precomposeunicode": String(everyNameIsComposed) });
  if (!everyNameIsComposed) await respellNewNamesAsTracked(repositoryDirectory, git, trackedPaths);
}

/** With composing off, a file the disk stores decomposed and Git tracks composed needs its own name. */
async function respellNewNamesAsTracked(
  repositoryDirectory: string,
  git: RunGit,
  trackedPaths: readonly string[],
): Promise<void> {
  const trackedByComposedPath = new Map(trackedPaths.map((path) => [path.normalize("NFC"), path]));
  for (const newPath of await listPaths(git, ["--others"])) {
    const trackedPath = isComposed(newPath) ? undefined : trackedByComposedPath.get(newPath.normalize("NFC"));
    if (trackedPath !== undefined && trackedPath !== newPath) {
      await respellOnDisk(repositoryDirectory, newPath, trackedPath);
    }
  }
}

async function respellOnDisk(repositoryDirectory: string, from: string, to: string): Promise<void> {
  const fromNames = from.split("/");
  let directory = repositoryDirectory;
  for (const [index, name] of to.split("/").entries()) {
    const fromName = fromNames[index] ?? name;
    if (fromName !== name) await rename(join(directory, fromName), join(directory, name));
    directory = join(directory, name);
  }
}
