import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

const OWNER_ONLY_FILE = 0o600;
const OWNER_ONLY_DIRECTORY = 0o700;

/**
 * Writes the file, and returns where its previous contents are kept when it had other ones.
 *
 * Writing the same contents again keeps the older backup, so running setup twice does not replace
 * the one copy worth having. `holdsSecret` limits the file and its backup to this user, also when
 * the file already exists: the mode given to writeFile applies only to a file it creates.
 */
export function replaceFileKeepingPrevious(
  filePath: string,
  contents: string,
  { holdsSecret }: { readonly holdsSecret: boolean },
): string | undefined {
  mkdirSync(dirname(filePath), {
    recursive: true,
    ...(holdsSecret ? { mode: OWNER_ONLY_DIRECTORY } : {}),
  });

  let previousPath: string | undefined;
  if (existsSync(filePath)) {
    if (holdsSecret) chmodSync(filePath, OWNER_ONLY_FILE);
    if (readFileSync(filePath, "utf8") === contents) return undefined;
    previousPath = `${filePath}.previous`;
    copyFileSync(filePath, previousPath);
    if (holdsSecret) chmodSync(previousPath, OWNER_ONLY_FILE);
  }
  writeFileSync(filePath, contents, holdsSecret ? { mode: OWNER_ONLY_FILE } : {});
  return previousPath;
}
