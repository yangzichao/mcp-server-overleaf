import {
  type ProjectSourceReader,
  type VisitedSourceFile,
  walkIncludedFiles,
} from "../includes/walkIncludedFiles.js";
import { directoryOf, findFirstExistingPath } from "../source/projectPaths.js";
import { findLabels } from "./findLabelsAndReferences.js";

/** xr, xr-hyper and zref-xr: `\externaldocument[S-]{supplement}` makes supplement's labels usable as S-…. */
const EXTERNAL_DOCUMENT_PATTERN =
  /\\z?externaldocument\*?\s*(?:\[([^[\]]*)\]\s*)?(?:\[[^[\]]*\]\s*)?\{([^{}]*)\}/g;

export interface ExternalLabels {
  readonly keys: string[];
  /** Prefixes of documents that are not in the project, whose labels cannot be checked. */
  readonly uncheckedPrefixes: string[];
}

export async function findExternalLabels(
  reader: ProjectSourceReader,
  visited: readonly VisitedSourceFile[],
): Promise<ExternalLabels> {
  const keys: string[] = [];
  const uncheckedPrefixes: string[] = [];
  for (const file of visited) {
    for (const match of file.text.matchAll(EXTERNAL_DOCUMENT_PATTERN)) {
      const prefix = (match[1] ?? "").trim();
      const written = (match[2] ?? "").trim();
      const lookup = findFirstExistingPath(
        [file.baseDirectory, "", directoryOf(file.path)],
        [written.endsWith(".tex") ? written : `${written}.tex`],
        reader.projectFiles,
      );
      if ("tried" in lookup) {
        uncheckedPrefixes.push(prefix);
        continue;
      }
      const walk = await walkIncludedFiles(reader, lookup.found);
      keys.push(...walk.visited.flatMap(findLabels).map((label) => `${prefix}${label.key}`));
    }
  }
  return { keys, uncheckedPrefixes };
}
