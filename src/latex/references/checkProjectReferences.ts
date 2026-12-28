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
import { checkCitations } from "./checkCitations.js";
import {
  findDuplicateDefinitions,
  findUndefinedUses,
  findUnusedDefinitions,
} from "./compareKeyOccurrences.js";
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
import type { ReferenceCheckReport } from "./referenceCheckReport.js";

/**
 * Checks a document's cross-references and citations from its source, the way a careful
 * co-author would before compiling: what is used but never defined, what is defined twice,
 * and which named files do not exist.
 */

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
  const citations = await checkCitations(reader, visited);
  const graphics = findMissingGraphics(visited, reader.projectFiles, directoryOf(mainTexFile));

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
    undefinedReferences: findUndefinedUses(checkableReferences, definedLabels, (key) =>
      definedLabels.has(key),
    ),
    duplicateLabels: findDuplicateDefinitions(labels),
    missingFiles: [...walk.missingIncludes, ...citations.missingBibliographyFiles, ...graphics.missing],
    unusedLabels: findUnusedDefinitions(labels, new Set(references.map((reference) => reference.key))),
    ...citations.report,
    pathsBuiltFromMacros: walk.pathsBuiltFromMacros + graphics.pathsBuiltFromMacros,
    texFilesNotIncluded: [...reader.projectFiles]
      .filter((path) => categorizeProjectFile(path) === "tex" && !visitedPaths.has(path))
      .sort(),
  };
}
