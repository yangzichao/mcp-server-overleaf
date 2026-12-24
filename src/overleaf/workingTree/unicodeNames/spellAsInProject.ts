/** Every ASCII name has one spelling only, and nearly every path is ASCII. */
export function hasOneSpelling(gitPath: string): boolean {
  for (let index = 0; index < gitPath.length; index++) {
    if (gitPath.charCodeAt(index) > 0x7f) return false;
  }
  return true;
}

export function isComposed(gitPath: string): boolean {
  return gitPath === gitPath.normalize("NFC");
}

/**
 * An accented letter can be stored as one character or as a letter and an accent. The two look
 * the same, a client may send either, and Git and Overleaf take them for different names.
 *
 * Gives the names on the way that the project already has in the project's own spelling. A name
 * the project does not have stays as it was asked for.
 */
export function spellAsInProject(gitPath: string, projectPaths: readonly string[]): string {
  const requested = gitPath.split("/");
  const composed = requested.map((name) => name.normalize("NFC"));
  let closest: { readonly names: readonly string[]; readonly exactNames: number } = {
    names: [],
    exactNames: 0,
  };
  for (const projectPath of projectPaths) {
    const names = projectPath.split("/");
    let shared = 0;
    let exactNames = 0;
    while (shared < requested.length && names[shared]?.normalize("NFC") === composed[shared]) {
      if (names[shared] === requested[shared]) exactNames++;
      shared++;
    }
    if (
      shared > closest.names.length ||
      (shared === closest.names.length && exactNames > closest.exactNames)
    ) {
      closest = { names: names.slice(0, shared), exactNames };
    }
  }
  return [...closest.names, ...requested.slice(closest.names.length)].join("/");
}
