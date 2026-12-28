import { describe, expect, it } from "vitest";

import { BIBER_READING_RULES } from "../../../src/latex/bibliography/bibliographyReadingRules.js";
import { keysAndFields, keysRead } from "../support/scannedBibliography.js";

const readByBiber = (text: string) => keysAndFields(text, BIBER_READING_RULES);

/** What biber 2.20 wrote to the .bbl file for the same text. */
describe("a .bib file read by biber", () => {
  it.each([
    "@comment{@misc{hidden, title = {H}}}",
    "@Comment{ a {nested} @misc{hidden, title = {H}} b }",
    "@comment\n{@misc{hidden, title = {H}}}",
    "@comment(@misc{hidden, title = {H}} (b))",
    '@comment{ an open quote " }',
  ])("has no entry in the body of %j", (comment) => {
    expect(keysRead(`${comment}\n@misc{after, title = {A}}\n`, BIBER_READING_RULES)).toEqual(["after"]);
  });

  it("has a comment from a % that starts a word to the end of the line, outside a value", () => {
    expect(
      readByBiber(
        [
          "note % @misc{hidden, title = {H}}",
          "@misc{a, % } the key",
          "  title = {T}, % @misc{hidden, title = {H}}",
          "  year = 2020 % last",
          "} % @misc{hidden, title = {H}}",
          "note% @misc{b, title = {B}}",
        ].join("\n"),
      ),
    ).toEqual([
      ["a", { title: "T", year: "2020" }],
      ["b", { title: "B" }],
    ]);
  });

  it("keeps a % inside a value, at the start of a line too", () => {
    expect(readByBiber("@misc{a, title = {First\n% second\n50% third}}")).toEqual([
      ["a", { title: "First\n% second\n50% third" }],
    ]);
  });

  it("lets either closer end an entry, and a name start with a digit where it names a macro", () => {
    expect(readByBiber("@misc(a, title = {A}}\n@misc{b, title = 20a17 # {B})\n")).toEqual([
      ["a", { title: "A" }],
      ["b", { title: "B" }],
    ]);
  });

  it("keeps the last of a repeated field, whatever the case of its name", () => {
    expect(readByBiber("@misc{a, title = {First}, Title = {Second}, TITLE = {Third}}")).toEqual([
      ["a", { title: "Third" }],
    ]);
  });

  it("has a key end at an apostrophe, which biber drops with the character after it", () => {
    expect(readByBiber("@misc{k'x, title = {A}}\n")).toEqual([["k", { title: "A" }]]);
  });

  it("reads an @string with a comma after its value, and one with nothing in it", () => {
    expect(readByBiber("@string{}\n@string{acm = {ACM},}\n@misc{a, publisher = acm}\n")).toEqual([
      ["a", { publisher: "ACM" }],
    ]);
  });
});
