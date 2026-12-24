import type { GitCommandResult } from "../gitCommandRunner.js";

type RunGit = (args: readonly string[]) => Promise<GitCommandResult>;

/** `git config --list -z` separates a name from its value with a newline, and entries with NUL. */
function parseSettings(output: string): Map<string, string> {
  const settings = new Map<string, string>();
  for (const entry of output.split("\0")) {
    const newline = entry.indexOf("\n");
    if (newline > 0) settings.set(entry.slice(0, newline), entry.slice(newline + 1));
  }
  return settings;
}

/**
 * Writes the settings that differ into the clone's own configuration. This runs every time a
 * clone is opened, so a clone that was interrupted before it had an author gets one, and a changed
 * OVERLEAF_GIT_AUTHOR_NAME takes effect. Setting names are given as Git prints them, in lower case.
 */
export async function keepCloneSettings(
  git: RunGit,
  wanted: Readonly<Record<string, string>>,
): Promise<void> {
  const current = parseSettings((await git(["config", "--local", "--list", "-z"])).stdout);
  for (const [name, value] of Object.entries(wanted)) {
    if (current.get(name) !== value) await git(["config", "--local", "--replace-all", name, value]);
  }
}
