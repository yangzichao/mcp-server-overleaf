import {
  BIBTEX_READING_RULES,
  type BibliographyReadingRules,
} from "../bibliography/bibliographyReadingRules.js";
import { chooseBibliographyReadingRules } from "../bibliography/chooseBibliographyReadingRules.js";
import { readBibliographyFiles } from "../bibliography/readBibliographyFiles.js";
import { withFilesWrittenByDocument } from "../includes/filesWrittenByDocument.js";
import { isGraphicOfTheDistribution } from "../includes/texDistributionFiles.js";
import {
  type MissingProjectFile,
  type ProjectSourceReader,
  type VisitedSourceFile,
  walkIncludedFiles,
} from "../includes/walkIncludedFiles.js";
import { categorizeProjectFile } from "../latexProjectFiles.js";
import { directoryOf, joinProjectDirectory } from "../source/projectPaths.js";
import {
  findDuplicateDefinitions,
  findUndefinedUses,
  findUnusedDefinitions,
} from "./compareKeyOccurrences.js";
import { findBibitems } from "./findBibliographySources.js";
import { findCitations } from "./findCitations.js";
import { findExternalLabels } from "./findExternalLabels.js";
import {
  findGraphicsInclusions,
  findGraphicsPaths,
  resolveGraphicsInclusion,
} from "./findGraphicsInclusions.js";
import {
  findLabels,
  findPossibleLabels,
  findReferences,
  PACKAGE_DEFINED_LABELS,
} from "./findLabelsAndReferences.js";
import type { KeyOccurrence } from "./keyOccurrence.js";
import { locateBibliographyFiles } from "./locateBibliographyFiles.js";
import { parseBibliographyEntries } from "./parseBibliographyEntries.js";
import type { ReferenceCheckReport } from "./referenceCheckReport.js";

/**
 * Checks a document's cross-references and citations from its source, the way a careful
 * co-author would before compiling: what is used but never defined, what is defined twice,
 * and which named files do not exist.
 */

interface BibliographyLookup {
  readonly entries: KeyOccurrence[];
  readonly files: string[];
  readonly missing: MissingProjectFile[];
}

async function readBibliographies(
  reader: ProjectSourceReader,
  visited: readonly VisitedSourceFile[],
  rules: BibliographyReadingRules,
): Promise<BibliographyLookup> {
  const { files, missing } = locateBibliographyFiles(visited, reader.projectFiles);
  const entries = parseBibliographyEntries(await readBibliographyFiles(reader, files), rules);
  return { entries, files, missing };
}

function findMissingGraphics(
  visited: readonly VisitedSourceFile[],
  projectFiles: ReadonlySet<string>,
  mainDirectory: string,
) {
  const graphicsPaths = visited
    .flatMap(findGraphicsPaths)
    .flatMap((path) => [joinProjectDirectory(mainDirectory, path) ?? path, path]);
  const missing: MissingProjectFile[] = [];
  let pathsBuiltFromMacros = 0;
  for (const file of visited) {
    const scan = findGraphicsInclusions(file, graphicsPaths);
    pathsBuiltFromMacros += scan.pathsBuiltFromMacros;
    for (const inclusion of scan.inclusions) {
      const lookup = resolveGraphicsInclusion(inclusion, projectFiles);
      if ("tried" in lookup && !isGraphicOfTheDistribution(inclusion.fileName)) {
        missing.push({ written: inclusion.written, location: inclusion.location, tried: lookup.tried });
      }
    }
  }
  return { missing, pathsBuiltFromMacros };
}

export async function checkProjectReferences(
  projectReader: ProjectSourceReader,
  mainTexFile: string,
): Promise<ReferenceCheckReport> {
  const reader = await withFilesWrittenByDocument(projectReader, mainTexFile);
  const walk = await walkIncludedFiles(reader, mainTexFile);
  const { visited } = walk;

  const labels = visited.flatMap(findLabels);
  const externalLabels = await findExternalLabels(reader, visited);
  const references = visited.flatMap(findReferences);
  const citationScans = visited.map(findCitations);
  const citations = citationScans.flatMap((scan) => scan.citations);
  const citesEveryEntry = citationScans.some((scan) => scan.citesEveryEntry);
  const bibitems = visited.flatMap(findBibitems);
  const rules = chooseBibliographyReadingRules(visited);
  // BibTeX finds smith2020 for \cite{Smith2020}, and biber does not.
  const citationKeyForm = rules === BIBTEX_READING_RULES ? (key: string) => key.toLowerCase() : undefined;
  const bibliography = await readBibliographies(reader, visited, rules);
  const graphics = findMissingGraphics(visited, reader.projectFiles, directoryOf(mainTexFile));

  const bibliographyDefinitions = [...bibliography.entries, ...bibitems];
  const citationsNotCheckedBecause =
    bibliography.missing.length > 0 && bibitems.length === 0
      ? `${bibliography.missing.map((missing) => missing.written).join(", ")} names a file that does not exist`
      : undefined;
  const definedLabels = new Set([
    ...labels.map((label) => label.key),
    ...visited.flatMap(findPossibleLabels),
    ...externalLabels.keys,
    ...PACKAGE_DEFINED_LABELS,
  ]);
  const checkableReferences = references.filter(
    ({ key }) => !externalLabels.uncheckedPrefixes.some((prefix) => prefix !== "" && key.startsWith(prefix)),
  );
  const visitedPaths = new Set(visited.map((file) => file.path));

  return {
    mainTexFile,
    checkedFiles: visited.map((file) => file.path),
    bibliographyFiles: bibliography.files,
    hasThebibliography: bibitems.length > 0,
    undefinedReferences: findUndefinedUses(checkableReferences, definedLabels),
    undefinedCitations: citationsNotCheckedBecause
      ? []
      : findUndefinedUses(
          citations,
          new Set(bibliographyDefinitions.map((entry) => entry.key)),
          citationKeyForm,
        ),
    duplicateLabels: findDuplicateDefinitions(labels),
    duplicateBibliographyKeys: findDuplicateDefinitions(bibliographyDefinitions, (key) => key.toLowerCase()),
    missingFiles: [...walk.missingIncludes, ...bibliography.missing, ...graphics.missing],
    unusedLabels: findUnusedDefinitions(labels, new Set(references.map((reference) => reference.key))),
    unusedBibliographyEntries: citesEveryEntry
      ? []
      : findUnusedDefinitions(
          bibliographyDefinitions,
          new Set(citations.map((citation) => citation.key)),
          citationKeyForm,
        ),
    citesEveryEntry,
    citationsNotCheckedBecause,
    pathsBuiltFromMacros: walk.pathsBuiltFromMacros + graphics.pathsBuiltFromMacros,
    texFilesNotIncluded: [...reader.projectFiles]
      .filter((path) => categorizeProjectFile(path) === "tex" && !visitedPaths.has(path))
      .sort(),
  };
}
