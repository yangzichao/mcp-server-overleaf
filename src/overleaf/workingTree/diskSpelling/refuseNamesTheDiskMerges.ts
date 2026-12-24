import { join } from "node:path";

import { lstatIfPresent } from "./directoryListings.js";

class NamesMergedByDiskError extends Error {}

function groupByNameIgnoringCase(gitPaths: readonly string[]): string[][] {
  const groups = new Map<string, string[]>();
  for (const gitPath of gitPaths) {
    const folded = gitPath.normalize("NFC").toLowerCase();
    const group = groups.get(folded);
    if (group) group.push(gitPath);
    else groups.set(folded, [gitPath]);
  }
  return [...groups.values()].filter((group) => group.length > 1);
}

/**
 * Overleaf keeps Figure1.csv and figure1.csv apart. A disk that ignores case, as macOS's does by
 * default, has room for one of them, so the clone holds one file under both names: editing or
 * pushing either writes its text over the other, and deleting either deletes both.
 */
export async function refuseNamesTheDiskMerges(
  repositoryDirectory: string,
  trackedPaths: readonly string[],
  outcome: string,
): Promise<void> {
  for (const group of groupByNameIgnoringCase(trackedPaths)) {
    const seen = new Map<string, string>();
    for (const gitPath of group) {
      const entry = await lstatIfPresent(join(repositoryDirectory, gitPath));
      if (entry === undefined) continue;
      const identity = `${entry.dev}:${entry.ino}`;
      const sameFile = seen.get(identity);
      if (sameFile !== undefined) {
        throw new NamesMergedByDiskError(
          `${sameFile} and ${gitPath} are two files in this project, but this computer's disk takes the names for one, ` +
            `so a change to either would overwrite the other. ${outcome} ` +
            "Rename one of them in Overleaf's editor, and then discard the local changes with manage_files (action discard_local_changes).",
        );
      }
      seen.set(identity, gitPath);
    }
  }
}
