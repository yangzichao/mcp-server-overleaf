import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

/** Git's name for the file below, as `git check-ignore --verbose` prints it. */
export const LOCAL_EXCLUDE_FILE = ".git/info/exclude";

/**
 * Junk that must never reach a co-author's project. Edits are committed with `git add
 * --all`, so anything the operating system or a stray local compile drops into the clone
 * would otherwise be published into someone's paper.
 *
 * This goes in `.git/info/exclude` rather than `.gitignore`, because `.gitignore` is a
 * tracked file and writing one would itself be a change pushed to Overleaf.
 */
const NEVER_PUBLISH_PATTERNS = [
  "# Written by mcp-server-overleaf. Local only; never pushed to Overleaf.",
  ".DS_Store",
  "Thumbs.db",
  "*.aux",
  "*.fdb_latexmk",
  "*.fls",
  "*.log",
  "*.out",
  "*.synctex.gz",
  // A local compile writes one beside every EPS figure.
  "*-eps-converted-to.pdf",
  "",
].join("\n");

export async function writeLocalExcludes(repositoryDirectory: string): Promise<void> {
  const excludePath = join(repositoryDirectory, LOCAL_EXCLUDE_FILE);
  await mkdir(dirname(excludePath), { recursive: true });
  await writeFile(excludePath, NEVER_PUBLISH_PATTERNS, "utf8");
}
