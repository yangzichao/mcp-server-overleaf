import { firstPersonName, isBracedWhole, lastNamePart } from "../../names/personNames.js";
import { foldLetters } from "../../text/foldLetters.js";
import { latexToUnicode } from "../../text/latexToUnicode.js";
import type { BibtexEntryDraft } from "../bibtex/bibtexEntry.js";

/**
 * Citation keys in the form Google Scholar made familiar: the first author's family name, the
 * year, and the first word of the title that is not a stopword, as `vaswani2017attention`. Keys
 * are lower-case ASCII letters and digits, which every BibTeX and biber version reads.
 */

const TITLE_STOPWORDS = new Set([
  "a",
  "an",
  "the",
  "on",
  "of",
  "in",
  "for",
  "and",
  "to",
  "with",
  "from",
  "by",
  "at",
  "as",
  "is",
  "are",
  "via",
  "toward",
  "towards",
  "into",
  "onto",
  "over",
  "about",
]);

const MATH = /(?<!\\)\$[^$]*(?<!\\)\$/g;

/** The words of a name or title in lower-case ASCII: accents dropped, LaTeX markup and math removed. */
export function asciiWords(text: string): string[] {
  return foldLetters(latexToUnicode(text.replace(MATH, " ")))
    .split(/[^a-z0-9]+/)
    .filter((word) => word !== "");
}

function firstFamilyName(names: string | undefined): string {
  const first = firstPersonName(names);
  if (first === undefined) return "";
  if (isBracedWhole(first)) {
    const words = asciiWords(first);
    return words.find((word) => !TITLE_STOPWORDS.has(word)) ?? words[0] ?? "";
  }
  return asciiWords(lastNamePart(first)).join("");
}

function firstTitleWord(title: string | undefined): string {
  const words = asciiWords(title ?? "");
  return words.find((word) => !TITLE_STOPWORDS.has(word)) ?? words[0] ?? "";
}

/** `anon` stands in for a work with no author or editor. */
export function citationKeyStem(draft: BibtexEntryDraft): string {
  const familyName = firstFamilyName(draft.fields.get("author") ?? draft.fields.get("editor"));
  const year = /\d{4}/.exec(draft.fields.get("year") ?? "")?.[0] ?? "";
  return `${familyName || "anon"}${year}${firstTitleWord(draft.fields.get("title"))}`;
}
