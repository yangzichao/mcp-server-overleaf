import type { OverleafGitRepository } from "../../../overleaf/overleafGitRepository.js";
import { describeDirectoryFiles, EMPTY_DIRECTORY_NOTE } from "./describeDirectoryFiles.js";

const PUBLISH_OR_KEEP =
  "Review the removal with read_project (view changes), then call push_changes to publish it, or manage_files (action discard_local_changes) to keep";

/** A file that was only ever in the clone is gone once deleted, and discarding local changes cannot bring it back. */
function describeWhatIsLeft(removedFiles: readonly string[], filesInOverleaf: ReadonlySet<string>): string {
  const lostFiles = removedFiles.filter((path) => !filesInOverleaf.has(path));
  const several = removedFiles.length > 1;
  if (lostFiles.length === 0) {
    return `${several ? "They are" : "It is"} still in Overleaf. ${PUBLISH_OR_KEEP} ${several ? "them" : "the file"}.`;
  }
  if (lostFiles.length === removedFiles.length) {
    return `${several ? "They were" : "It was"} never pushed to Overleaf, so no copy is left and there is nothing to publish.`;
  }
  return (
    `${lostFiles.join(", ")} ${lostFiles.length === 1 ? "was" : "were"} never pushed to Overleaf, so no copy is left. ` +
    `The rest is still in Overleaf. ${PUBLISH_OR_KEEP} the rest.`
  );
}

/**
 * Removes a file, or a directory with everything in it, from the clone. stageAllAndCommit runs
 * `git add --all`, which records the deletion when push_changes runs, so nothing here touches the
 * index.
 */
export async function deleteFileAction(repository: OverleafGitRepository, path: string): Promise<string> {
  const directories = repository.directories();
  const kind = await directories.describePathKind(path);
  if (kind === "missing") return `${path} is not in the project, so there is nothing to delete.`;
  const filesInOverleaf = new Set(await repository.listFilesInOverleaf(path));
  if (kind === "file") {
    await repository.deleteFile(path);
    const removedFiles = filesInOverleaf.size > 0 ? [...filesInOverleaf] : [path];
    return `Deleted ${path} from the local clone. ${describeWhatIsLeft(removedFiles, filesInOverleaf)}`;
  }
  const removedFiles = await directories.deleteDirectory(path);
  if (removedFiles.length === 0)
    return `Deleted the empty directory ${path} from the local clone. ${EMPTY_DIRECTORY_NOTE}`;
  return (
    `Deleted the directory ${path} and ${describeDirectoryFiles(removedFiles)} from the local clone. ` +
    describeWhatIsLeft(removedFiles, filesInOverleaf)
  );
}
