import type { BibliographyReadingRules } from "./bibliographyReadingRules.js";

export interface KeyedBibliographyEntry {
  readonly key: string;
  readonly fields: ReadonlyMap<string, string>;
}

/** The keys in a field such as `ids = {old2019, older2018}`. */
export function readKeyList(entry: KeyedBibliographyEntry, fieldName: string): string[] {
  return (entry.fields.get(fieldName) ?? "")
    .split(",")
    .map((key) => key.trim())
    .filter((key) => key !== "");
}

/**
 * Finds the entry a citation means. BibTeX finds smith2020 for \cite{Smith2020}, and biber does
 * not. biber also finds an entry by each key in its `ids` field, unless an entry has that key as
 * its own. The first entry with a key wins, as it does for both programs.
 */
export class CitationKeyIndex<Entry extends KeyedBibliographyEntry> {
  private readonly entriesByComparableKey = new Map<string, Entry>();
  private readonly ignoresLetterCase: boolean;
  /** The first entry for each key, in the order written. */
  readonly distinctEntries: readonly Entry[];

  constructor(entries: readonly Entry[], rules: BibliographyReadingRules) {
    this.ignoresLetterCase = rules.grammar === "BibTeX";
    for (const entry of entries) this.addUnlessTaken(entry.key, entry);
    this.distinctEntries = [...this.entriesByComparableKey.values()];
    if (rules.grammar !== "biber") return;
    for (const entry of this.distinctEntries) {
      for (const alias of readKeyList(entry, "ids")) this.addUnlessTaken(alias, entry);
    }
  }

  /** Two keys with the same comparable form name the same entry. */
  comparableKey(key: string): string {
    return this.ignoresLetterCase ? key.toLowerCase() : key;
  }

  find(citationKey: string): Entry | undefined {
    return this.entriesByComparableKey.get(this.comparableKey(citationKey));
  }

  private addUnlessTaken(key: string, entry: Entry): void {
    const comparable = this.comparableKey(key);
    if (!this.entriesByComparableKey.has(comparable)) this.entriesByComparableKey.set(comparable, entry);
  }
}
