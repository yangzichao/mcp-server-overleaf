import { locationOf, type ScannedSource, type SourceLocation } from "../source/scannedSource.js";
import type { RejectedText } from "./bibliographyCursor.js";

/** A place in a .bib file where BibTeX or biber reports an error. */
export interface BibliographySyntaxError {
  /** Where the program gives up, which is often the line after the mistake. */
  readonly location: SourceLocation;
  /** The start of the entry or command as written, e.g. `@article{smith2020`. */
  readonly command: string;
  readonly commandLocation: SourceLocation;
  readonly expected: string;
  /** What stands there instead; undefined at the end of the file. */
  readonly found: string | undefined;
}

const START_OF_A_COMMAND = /[^,=\n\r]{1,60}/y;
const FOUND_TEXT = /[^\s,=#%{}()"]{1,30}|./uy;

function matchAt(pattern: RegExp, text: string, position: number): string | undefined {
  pattern.lastIndex = position;
  return pattern.exec(text)?.[0].trim();
}

export function describeRejection(
  source: ScannedSource,
  commandPosition: number,
  rejected: RejectedText,
): BibliographySyntaxError {
  return {
    location: locationOf(source, rejected.position),
    command: matchAt(START_OF_A_COMMAND, source.text, commandPosition) ?? "@",
    commandLocation: locationOf(source, commandPosition),
    expected: rejected.expected,
    found: matchAt(FOUND_TEXT, source.text, rejected.position),
  };
}
