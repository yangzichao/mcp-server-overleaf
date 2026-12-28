import { type CitationKeyIndex, readKeyList } from "../bibliography/citationKeyIndex.js";
import type { ScannedBibliographyEntry } from "../bibliography/scanBibliographyFiles.js";

/** Fields through which a cited entry brings in others: BibTeX knows crossref, biblatex all of them. */
const FIELDS_NAMING_OTHER_ENTRIES = ["crossref", "xref", "xdata", "entryset", "related"];

/**
 * The keys of the entries a document neither cites nor needs for an entry it cites. An @xdata
 * entry only holds fields for others and no document can cite it, so it is never listed.
 */
export function findUncitedEntries(
  entries: CitationKeyIndex<ScannedBibliographyEntry>,
  citedKeys: readonly string[],
): string[] {
  const needed = new Set<ScannedBibliographyEntry>();
  const keysToFollow = [...citedKeys];
  for (let key = keysToFollow.pop(); key !== undefined; key = keysToFollow.pop()) {
    const entry = entries.find(key);
    if (!entry || needed.has(entry)) continue;
    needed.add(entry);
    keysToFollow.push(...FIELDS_NAMING_OTHER_ENTRIES.flatMap((name) => readKeyList(entry, name)));
  }
  return entries.distinctEntries
    .filter((entry) => !needed.has(entry) && entry.entryTypeInLowerCase !== "xdata")
    .map((entry) => entry.key);
}
