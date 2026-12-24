import { findIgnoredRanges } from "./ignoredText/findIgnoredRanges.js";

/**
 * LaTeX source as the static checks should read it: without the text TeX does not read as code.
 * Every newline is kept, so a line number found in the prepared text is the line number in the file.
 */

function replaceIgnoredText(source: string, replacement: string): string {
  let prepared = "";
  let cursor = 0;
  for (const { start, end } of findIgnoredRanges(source)) {
    prepared += source.slice(cursor, start) + source.slice(start, end).replace(/[^\n]/g, replacement);
    cursor = end;
  }
  return prepared + source.slice(cursor);
}

export function prepareLatexSource(source: string): string {
  return replaceIgnoredText(source, "");
}

/**
 * The same reading as `prepareLatexSource`, but ignored text becomes spaces instead of
 * disappearing, so the result is exactly as long as the source and every index in it is the index
 * in the file. For edits that map a match back onto the original text.
 */
export function maskLatexSource(source: string): string {
  return replaceIgnoredText(source, " ");
}
