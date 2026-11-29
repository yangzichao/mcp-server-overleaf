// The date (YYYY-MM-DD) of the last commit that touched any of the given paths, or undefined
// when Git history is not available. The Pages workflow checks out full history for this.
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const runExecutable = promisify(execFile);

export async function readGitLastModifiedDate(repositoryRoot, repositoryPaths) {
  try {
    const { stdout } = await runExecutable("git", ["log", "-1", "--format=%cs", "--", ...repositoryPaths], {
      cwd: repositoryRoot,
    });
    return stdout.trim() || undefined;
  } catch {
    return undefined;
  }
}
