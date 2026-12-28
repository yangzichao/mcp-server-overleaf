import { locationOf, type SourceLocation, scanSource } from "../source/scannedSource.js";
import { BibliographyCursor } from "./bibliographyCursor.js";
import { BibliographyMacros } from "./bibliographyMacros.js";
import type { BibliographyReadingRules } from "./bibliographyReadingRules.js";
import { type BibliographySyntaxError, describeRejection } from "./bibliographySyntaxError.js";
import { type BibliographyEntryRead, readBibliographyCommand } from "./readBibliographyCommand.js";

export interface BibliographyFile {
  readonly path: string;
  readonly text: string;
}

export interface ScannedBibliographyEntry extends BibliographyEntryRead {
  readonly location: SourceLocation;
}

export interface BibliographyScan {
  readonly entries: ScannedBibliographyEntry[];
  /** Every error BibTeX reports, or the first in each file for biber, which reads no further. */
  readonly syntaxErrors: BibliographySyntaxError[];
}

/**
 * Reads .bib files in the order a document names them, sharing their @string macros. Outside an
 * entry the programs read nothing but `@`, so an `@` inside a field value starts no entry, and
 * after an error BibTeX goes on from the character it rejected. biber gives up at an error; the
 * entries after it are read all the same, since they are there once the error is corrected.
 */
export function scanBibliographyFiles(
  files: readonly BibliographyFile[],
  rules: BibliographyReadingRules,
): BibliographyScan {
  const macros = new BibliographyMacros(rules);
  const scans = files.map((file) => scanBibliographyFile(file, rules, macros));
  return {
    entries: scans.flatMap((scan) => scan.entries),
    syntaxErrors: scans.flatMap((scan) => scan.syntaxErrors),
  };
}

function scanBibliographyFile(
  file: BibliographyFile,
  rules: BibliographyReadingRules,
  macros: BibliographyMacros,
): BibliographyScan {
  const { text } = file;
  const source = scanSource(file.path, text);
  const lastLineStart = startOfTheLastLine(text);
  const entries: ScannedBibliographyEntry[] = [];
  const syntaxErrors: BibliographySyntaxError[] = [];
  let position = 0;
  for (;;) {
    const cursor = new BibliographyCursor(text, position, rules.grammar);
    if (!cursor.skipToNextAt()) return { entries, syntaxErrors };
    const at = cursor.position;
    cursor.position += 1;
    const entry = readBibliographyCommand(cursor, macros);
    if (entry) entries.push({ ...entry, location: locationOf(source, at) });
    if (cursor.rejected && (rules.grammar === "BibTeX" || syntaxErrors.length === 0)) {
      syntaxErrors.push(describeRejection(source, at, cursor.rejected));
    }
    position = cursor.position;
    if (rules.stopsAtTheLastLine && position >= lastLineStart) return { entries, syntaxErrors };
  }
}

/** BibTeX ends a line at `\n` or at `\r`, so a file that ends in `\r\n` ends with an empty line. */
function startOfTheLastLine(text: string): number {
  const end = /[\n\r]$/.test(text) ? text.length - 1 : text.length;
  return Math.max(text.lastIndexOf("\n", end - 1), text.lastIndexOf("\r", end - 1)) + 1;
}
