import { chooseBibliographyReadingRules } from "../latex/bibliography/chooseBibliographyReadingRules.js";
import { CitationKeyIndex, readKeyList } from "../latex/bibliography/citationKeyIndex.js";
import { readBibliographyFiles } from "../latex/bibliography/readBibliographyFiles.js";
import { withFilesWrittenByDocument } from "../latex/includes/filesWrittenByDocument.js";
import { type ProjectSourceReader, walkIncludedFiles } from "../latex/includes/walkIncludedFiles.js";
import { findCitations } from "../latex/references/findCitations.js";
import { locateBibliographyFiles } from "../latex/references/locateBibliographyFiles.js";
import { type BibliographyRecord, parseBibliographyRecords } from "./parseBibliographyRecords.js";

/**
 * The bibliography entries a document actually cites, in the order it first cites them.
 * Entries nobody cites do not reach the reader, so they are not worth a lookup.
 */

export interface CitedBibliography {
  readonly bibliographyFiles: string[];
  /** Cited entries in first-citation order, or every entry when the document has \nocite{*}. */
  readonly records: BibliographyRecord[];
  /** The entries a key stands for, cited or not: none, one, or the members of a biblatex @set. */
  readonly recordsNamed: (key: string) => BibliographyRecord[];
  /** Cited keys with no entry in any bibliography file; check_references reports these. */
  readonly keysWithoutEntries: string[];
  readonly citesEveryEntry: boolean;
}

export async function collectCitedRecords(
  projectReader: ProjectSourceReader,
  mainTexFile: string,
): Promise<CitedBibliography> {
  const reader = await withFilesWrittenByDocument(projectReader, mainTexFile);
  const { visited } = await walkIncludedFiles(reader, mainTexFile);
  const scans = visited.map(findCitations);
  const citedKeys = [...new Set(scans.flatMap((scan) => scan.citations.map((citation) => citation.key)))];
  const citesEveryEntry = scans.some((scan) => scan.citesEveryEntry);

  const { files } = locateBibliographyFiles(visited, reader.projectFiles);
  const rules = chooseBibliographyReadingRules(visited);
  const index = new CitationKeyIndex(
    parseBibliographyRecords(await readBibliographyFiles(reader, files), rules),
    rules,
  );
  const recordsNamed = (key: string) => recordsOf(index.find(key), index);
  const uncitedRecords = citesEveryEntry
    ? index.distinctEntries.filter((record) => record.entryType !== "xdata")
    : [];
  return {
    bibliographyFiles: files,
    records: [
      ...new Set([
        ...citedKeys.flatMap(recordsNamed),
        ...uncitedRecords.flatMap((record) => recordsOf(record, index)),
      ]),
    ],
    recordsNamed,
    keysWithoutEntries: citedKeys.filter((key) => !index.find(key)),
    citesEveryEntry,
  };
}

/** A biblatex @set prints its members together and has no title of its own to look up. */
function recordsOf(
  record: BibliographyRecord | undefined,
  index: CitationKeyIndex<BibliographyRecord>,
): BibliographyRecord[] {
  if (!record) return [];
  if (record.entryType !== "set") return [record];
  return readKeyList(record, "entryset").flatMap((key) => index.find(key) ?? []);
}
