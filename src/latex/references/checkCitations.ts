import { chooseBibliographyReadingRules } from "../bibliography/chooseBibliographyReadingRules.js";
import { CitationKeyIndex } from "../bibliography/citationKeyIndex.js";
import { readBibliographyFiles } from "../bibliography/readBibliographyFiles.js";
import { scanBibliographyFiles } from "../bibliography/scanBibliographyFiles.js";
import type {
  MissingProjectFile,
  ProjectSourceReader,
  VisitedSourceFile,
} from "../includes/walkIncludedFiles.js";
import {
  findDuplicateDefinitions,
  findUndefinedUses,
  findUnusedDefinitions,
} from "./compareKeyOccurrences.js";
import { findBibitems } from "./findBibliographySources.js";
import { findCitations } from "./findCitations.js";
import { findUncitedEntries } from "./findUncitedEntries.js";
import { locateBibliographyFiles } from "./locateBibliographyFiles.js";
import type { CitationReport } from "./referenceCheckReport.js";

/**
 * Checks what a document cites against its .bib files, as BibTeX or biber finds the entries, and
 * against its \bibitem keys, which LaTeX itself finds and only in the same letter case.
 */
export async function checkCitations(
  reader: ProjectSourceReader,
  visited: readonly VisitedSourceFile[],
): Promise<{ report: CitationReport; missingBibliographyFiles: MissingProjectFile[] }> {
  const scans = visited.map(findCitations);
  const citations = scans.flatMap((scan) => scan.citations);
  const citesEveryEntry = scans.some((scan) => scan.citesEveryEntry);
  const citedKeys = [...new Set(citations.map((citation) => citation.key))];

  const { files, missing } = locateBibliographyFiles(visited, reader.projectFiles);
  const rules = chooseBibliographyReadingRules(visited);
  const { entries, syntaxErrors } = scanBibliographyFiles(await readBibliographyFiles(reader, files), rules);
  const entryIndex = new CitationKeyIndex(entries, rules);
  const bibitems = visited.flatMap(findBibitems);
  const bibitemKeys = new Set(bibitems.map((bibitem) => bibitem.key));

  const citationsNotCheckedBecause =
    missing.length > 0 && bibitems.length === 0
      ? `${missing.map((file) => file.written).join(", ")} names a file that does not exist`
      : undefined;

  const report: CitationReport = {
    bibliographyFiles: files,
    bibliographyProgram: rules.grammar,
    hasThebibliography: bibitems.length > 0,
    undefinedCitations: citationsNotCheckedBecause
      ? []
      : findUndefinedUses(
          citations,
          [...entries.map((entry) => entry.key), ...bibitemKeys],
          (key) => bibitemKeys.has(key) || entryIndex.find(key) !== undefined,
        ),
    duplicateBibliographyKeys: findDuplicateDefinitions([
      ...entries.map(({ key, location }) => ({
        key,
        location,
        comparableKey: entryIndex.comparableKey(key),
      })),
      ...bibitems.map(({ key, location }) => ({ key, location, comparableKey: key })),
    ]),
    bibliographySyntaxErrors: syntaxErrors,
    unusedBibliographyEntries: citesEveryEntry
      ? []
      : [
          ...findUncitedEntries(entryIndex, citedKeys),
          ...findUnusedDefinitions(bibitems, new Set(citedKeys)),
        ],
    citesEveryEntry,
    citationsNotCheckedBecause,
  };
  return { report, missingBibliographyFiles: missing };
}
