import { describe, expect, it } from "vitest";

import {
  BIBER_READING_RULES,
  BIBTEX_READING_RULES,
  type BibliographyReadingRules,
} from "../../../src/latex/bibliography/bibliographyReadingRules.js";
import { scanBibliographyFiles } from "../../../src/latex/bibliography/scanBibliographyFiles.js";

/** Each error as "line: found, expected", the way BibTeX 0.99d and biber 2.20 place it. */
function errorsIn(text: string, rules: BibliographyReadingRules): string[] {
  return scanBibliographyFiles([{ path: "refs.bib", text }], rules).syntaxErrors.map(
    ({ location, found, expected }) =>
      found === undefined ? `end of file, not ${expected}` : `${location.line}: ${found}, not ${expected}`,
  );
}

const AFTER = "\n@misc{after, title = {A}}\n\n";

describe("a .bib syntax error", () => {
  it.each([
    ["a missing comma", "@misc{a,\n  title = {T}\n  year = 2020\n}", '3: year, not "," or "}"'],
    ["a missing =", "@misc{a, title {T}}", '1: {, not "="'],
    ["a value with no braces", "@misc{a, title = Deep Learning}", '1: Learning, not "," or "}"'],
    ["no value", "@misc{a, title = , year = 2020}", "1: ,, not a value in braces or quotes"],
    ["two commas", "@misc{a, title = {T},, year = 2020}", "1: ,, not a field name"],
    ["a field name with a space", "@misc{a, book title = {T}}", '1: title, not "="'],
    ["a } in a quoted value", '@misc{a, title = "x } y"}', '1: }, not the closing " of a value'],
    ["an unclosed entry", "@misc{a, title = {T}\n", '3: @misc, not "," or "}"'],
    ["an unclosed @string", "@string{acm = {ACM}\n", '3: @misc, not "}"'],
    ["text that holds an @", "write to me@example.org", '2: @misc, not "{"'],
  ])("is found by both programs in %s", (_what, text, expected) => {
    expect(errorsIn(text + AFTER, BIBTEX_READING_RULES)).toEqual([expected]);
    expect(errorsIn(text + AFTER, BIBER_READING_RULES)).toEqual([expected]);
  });

  it.each([
    ["no comma after the key", "@misc{a}", '1: }, not ","'],
    ["no key", "@misc{, title = {T}}", "1: ,, not a citation key"],
    ["a parenthesis in the key", "@misc{smith(2020), title = {T}}", '1: (, not ","'],
    ["a @comment with no braces", "@comment old entries", '1: old, not "{"'],
    ["an unclosed @comment", "@comment{ {old }", "end of file, not the end of the @comment"],
  ])("is found by biber alone in %s", (_what, text, expected) => {
    expect(errorsIn(text + AFTER, BIBTEX_READING_RULES)).toEqual([]);
    expect(errorsIn(text + AFTER, BIBER_READING_RULES)).toEqual([expected]);
  });

  it.each([
    ["a % between fields", "@misc{a,\n% old\n  title = {T}}", "2: %, not a field name"],
    ["a comma after an @string", "@string{acm = {ACM},}", '1: ,, not "}"'],
    ["the other closer", "@misc{a, title = {T})", '1: ), not "," or "}"'],
    ["a number run into letters", "@misc{a, year = 2020a}", '1: a, not "," or "}"'],
  ])("is found by BibTeX alone in %s", (_what, text, expected) => {
    expect(errorsIn(text + AFTER, BIBTEX_READING_RULES)).toEqual([expected]);
    expect(errorsIn(text + AFTER, BIBER_READING_RULES)).toEqual([]);
  });

  it("is reported each time by BibTeX, and once a file by biber, which reads no further", () => {
    const twoMissingCommas = "@misc{a, title = {T} year = 1}\n@misc{b, title = {T} year = 2}\n\n";
    expect(errorsIn(twoMissingCommas, BIBTEX_READING_RULES)).toHaveLength(2);
    expect(errorsIn(twoMissingCommas, BIBER_READING_RULES)).toEqual(['1: year, not "," or "}"']);
  });

  it("names the entry it is in and the line the entry starts on", () => {
    const text = "\n@article{smith2020,\n  title = {T}\n  year = 2020\n}\n\n";
    const { syntaxErrors } = scanBibliographyFiles([{ path: "refs.bib", text }], BIBTEX_READING_RULES);
    expect(syntaxErrors).toEqual([
      {
        location: { path: "refs.bib", line: 4 },
        command: "@article{smith2020",
        commandLocation: { path: "refs.bib", line: 2 },
        expected: '"," or "}"',
        found: "year",
      },
    ]);
  });
});
