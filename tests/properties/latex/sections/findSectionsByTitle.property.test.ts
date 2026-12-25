import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { parseLatexSections } from "../../../../src/latex/parseLatexSections.js";
import {
  describeSectionPlace,
  findSectionsByTitle,
} from "../../../../src/latex/sections/findSectionsByTitle.js";

/** Few titles, some a part of another, so that they repeat at every depth. */
const heading = fc.record({
  command: fc.constantFrom("section", "subsection", "subsubsection"),
  title: fc.constantFrom("Results", "Result", "results", "Study 1", "Study 1 > Results", "Setup (lines 1-2)"),
});

describe("findSectionsByTitle properties", () => {
  it("finds each section alone by the name a refusal gives it", () => {
    fc.assert(
      fc.property(fc.array(heading, { maxLength: 12 }), (headings) => {
        const sections = parseLatexSections(
          headings.map(({ command, title }) => `\\${command}{${title}}\nText.`).join("\n"),
        );
        expect(sections).toHaveLength(headings.length);
        for (const section of sections) {
          expect(findSectionsByTitle(sections, describeSectionPlace(sections, section))).toEqual([section]);
        }
      }),
    );
  });
});
