import type { DocumentOperation } from "./overleafRealtimeSession.js";
import { buildTextChangeOperations } from "./textChanges/textChangeOperations.js";

export type ReplacementOperations =
  | { readonly status: "not-found" }
  | { readonly status: "ambiguous"; readonly occurrenceCount: number }
  | {
      readonly status: "replaced";
      readonly occurrenceCount: number;
      readonly operations: readonly DocumentOperation[];
    };

function findOccurrenceOffsets(text: string, findText: string): number[] {
  const offsets: number[] = [];
  for (
    let offset = text.indexOf(findText);
    offset !== -1;
    offset = text.indexOf(findText, offset + findText.length)
  ) {
    offsets.push(offset);
  }
  return offsets;
}

/**
 * Turns the snippet at `offset` into `replaceWith` by sending only the characters that differ.
 * Deleting the whole snippet would also take away the comments and the co-authors' suggestions
 * in the parts that stay the same.
 */
export function buildSnippetChangeOperations(
  offset: number,
  findText: string,
  replaceWith: string,
): DocumentOperation[] {
  return buildTextChangeOperations(findText, replaceWith).map((operation) => ({
    ...operation,
    p: operation.p + offset,
  }));
}

export function buildReplacementOperations(
  text: string,
  findText: string,
  replaceWith: string,
  replaceAll: boolean,
): ReplacementOperations {
  if (findText === "") throw new Error("findText is empty; give the exact text to replace.");
  const offsets = findOccurrenceOffsets(text, findText);
  if (offsets.length === 0) return { status: "not-found" };
  if (offsets.length > 1 && !replaceAll) return { status: "ambiguous", occurrenceCount: offsets.length };

  // Overleaf applies the operations of one update in order, each against the text the previous
  // one left. Working from the last match back means every offset is still where it was found.
  const operations = offsets
    .reverse()
    .flatMap((offset) => buildSnippetChangeOperations(offset, findText, replaceWith));
  return { status: "replaced", occurrenceCount: offsets.length, operations };
}
