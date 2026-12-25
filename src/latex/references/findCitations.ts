import { locationOf, type ScannedSource } from "../source/scannedSource.js";
import { type KeyOccurrence, splitKeys } from "./keyOccurrence.js";

/**
 * Citation commands from LaTeX, natbib, biblatex and apacite. biblatex's \DeclareAutoCiteCommand
 * and its kin define commands and cite nothing.
 */

/** apacite puts what comes before the key in angle brackets: \cite<see>[p.~2]{b}. */
const CITATION_PATTERN =
  /\\(?=[A-Za-z]*cite|Cite)([A-Za-z]+)\*?(?:\s*<[^<>{}]*>)?((?:\s*\[[^[\]]*\]){0,2})\s*\{([^{}]*)\}/g;
/** biblatex's multicite commands repeat the bracket-and-key group: \cites[see][]{a}[p.~2]{b}. */
const FURTHER_MULTICITE_GROUP = /(?:\s*\[[^[\]]*\]){0,2}\s*\{([^{}]*)\}/y;
/** citetext and newcites take text, and natbib's citeleft and its like are renewed with punctuation. */
const TAKES_NO_KEYS =
  /(style|setup|true|false|type|color|text|left|right|punct|sep|name|names|open|close|newcites)$/;
/** biblatex's \volcite{2}[5]{key}: the volume comes first. */
const VOLUME_CITE_KEYS = /(?:\s*\[[^[\]]*\])?\s*\{([^{}]*)\}/y;

export interface CitationScan {
  readonly citations: KeyOccurrence[];
  /** True once the source has \nocite{*}, which cites every entry in the bibliography. */
  readonly citesEveryEntry: boolean;
}

export function findCitations(source: ScannedSource): CitationScan {
  const citations: KeyOccurrence[] = [];
  let citesEveryEntry = false;

  const add = (command: string, writtenKeys: string, index: number): void => {
    for (const key of splitKeys(writtenKeys, true)) {
      if (key === "*") citesEveryEntry = true;
      else citations.push({ key, command, location: locationOf(source, index) });
    }
  };

  for (const match of source.text.matchAll(CITATION_PATTERN)) {
    const command = match[1] ?? "cite";
    if (TAKES_NO_KEYS.test(command)) continue;
    if (command.toLowerCase().endsWith("volcite")) {
      VOLUME_CITE_KEYS.lastIndex = match.index + match[0].length;
      add(command, VOLUME_CITE_KEYS.exec(source.text)?.[1] ?? "", match.index);
      continue;
    }
    add(command, match[3] ?? "", match.index);
    if (!command.toLowerCase().endsWith("cites")) continue;

    FURTHER_MULTICITE_GROUP.lastIndex = match.index + match[0].length;
    for (
      let group = FURTHER_MULTICITE_GROUP.exec(source.text);
      group;
      group = FURTHER_MULTICITE_GROUP.exec(source.text)
    ) {
      add(command, group[1] ?? "", match.index);
    }
  }

  return { citations, citesEveryEntry };
}
