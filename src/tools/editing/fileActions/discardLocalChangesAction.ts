import type { OverleafGitRepository } from "../../../overleaf/overleafGitRepository.js";

/** Resets the clone to Overleaf's current version, unpushed commits included. */
export async function discardLocalChangesAction(repository: OverleafGitRepository): Promise<string> {
  const pendingFiles = await repository.getWorkingTreeStatus({ filesInNewFolders: true });
  // Reset even with nothing to discard: it also opens a clone that a pull cannot move forward.
  const { discardedCommits } = await repository.discardAllLocalChanges();
  if (pendingFiles.length === 0 && discardedCommits === 0) {
    return "No local changes to discard. The clone now matches Overleaf.";
  }
  const parts = [`Discarded local changes to ${pendingFiles.length} file(s)`];
  if (discardedCommits > 0) parts.push(`and ${discardedCommits} unpushed commit(s)`);
  return `${parts.join(" ")}. The clone now matches Overleaf.`;
}
