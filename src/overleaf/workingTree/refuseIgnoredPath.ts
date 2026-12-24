import { LOCAL_EXCLUDE_FILE } from "../clone/neverPublishedFiles.js";
import type { GitCommandResult } from "../gitCommandRunner.js";

type RunGit = (
  args: readonly string[],
  options?: { tolerateFailure?: boolean; standardInput?: string },
) => Promise<GitCommandResult>;

async function checkIgnore(git: RunGit, flags: readonly string[], gitPaths: readonly string[]) {
  const { exitCode, stdout, stderr } = await git(["check-ignore", "--stdin", "-z", ...flags], {
    tolerateFailure: true,
    standardInput: gitPaths.map((path) => `./${path}\0`).join(""),
  });
  if (exitCode !== 0 && exitCode !== 1) throw new Error(`Could not check Git ignore rules: ${stderr}`);
  return stdout.split("\0").filter(Boolean);
}

/** The paths Git would leave out of a commit. A file it already tracks is never one of them. */
export async function findIgnoredPaths(git: RunGit, gitPaths: readonly string[]): Promise<Set<string>> {
  if (gitPaths.length === 0) return new Set();
  const ignored = await checkIgnore(git, [], gitPaths);
  return new Set(ignored.map((path) => path.replace(/^\.\//, "")));
}

async function describeIgnoreRule(git: RunGit, gitPath: string): Promise<string> {
  const [source = "", , pattern = ""] = await checkIgnore(git, ["--verbose"], [gitPath]);
  if (source.endsWith(LOCAL_EXCLUDE_FILE)) {
    return `this server never publishes ${pattern}, which a compile or the operating system writes`;
  }
  return `rule ${pattern} in ${source}`;
}

/**
 * `git add --all` leaves an ignored file out without a word, so writing one would answer
 * "created" and the push would then publish everything but that file.
 */
export async function refuseIgnoredPath(git: RunGit, gitPath: string, outcome: string): Promise<void> {
  if ((await findIgnoredPaths(git, [gitPath])).size === 0) return;
  throw new Error(
    `Git ignores ${gitPath} (${await describeIgnoreRule(git, gitPath)}), so push_changes would leave it out. ${outcome}`,
  );
}
