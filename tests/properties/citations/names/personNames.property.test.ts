import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { firstFamilyName } from "../../../../src/citations/names/personNames.js";

const nameWord = fc
  .stringMatching(/^[A-Z][a-z]{1,9}$/)
  .filter((word) => !["and", "others"].includes(word.toLowerCase()));
const authorField = fc
  .record({
    family: nameWord,
    given: fc.array(nameWord, { minLength: 1, maxLength: 2 }),
    familyFirst: fc.boolean(),
    braced: fc.boolean(),
    generation: fc.constantFrom("", " Jr.", " III"),
    coauthors: fc.array(nameWord, { maxLength: 3 }),
    separator: fc.constantFrom(" and ", " AND ", "\nand "),
  })
  .map((author) => {
    const family = author.braced ? `{${author.family}}` : author.family;
    const first = author.familyFirst
      ? `${family}, ${author.given.join(" ")}`
      : `${author.given.join(" ")} ${family}${author.generation}`;
    return { family: author.family, written: [first, ...author.coauthors].join(author.separator) };
  });

describe("firstFamilyName properties", () => {
  it("takes the first author's family name in either name order, braced or not", () => {
    fc.assert(
      fc.property(authorField, ({ family, written }) => {
        expect(firstFamilyName(written)).toBe(family);
      }),
    );
  });
});
