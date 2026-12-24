import { existsSync } from "node:fs";

const HOMEBREW_VERSIONED_NODE = /^(.+)\/Cellar\/(node(?:@\d+)?)\/[^/]+\/bin\/node$/;

/**
 * Homebrew keeps each Node release in a directory named after its version and deletes that
 * directory on upgrade, which would leave every registered client pointing at nothing. The link
 * under `opt` always leads to the installed release.
 */
export function lastingNodePath(
  runningNodePath: string,
  pathExists: (path: string) => boolean = existsSync,
): string {
  const [, homebrewDirectory, formula] = HOMEBREW_VERSIONED_NODE.exec(runningNodePath) ?? [];
  if (homebrewDirectory === undefined || formula === undefined) return runningNodePath;
  const linkedPath = `${homebrewDirectory}/opt/${formula}/bin/node`;
  return pathExists(linkedPath) ? linkedPath : runningNodePath;
}
