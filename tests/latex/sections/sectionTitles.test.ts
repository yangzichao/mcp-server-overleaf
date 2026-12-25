import { describe, expect, it } from "vitest";

import {
  extractSectionText,
  parseLatexSections,
  replaceSectionText,
} from "../../../src/latex/parseLatexSections.js";
import {
  describeSectionPlace,
  findSectionsByTitle,
} from "../../../src/latex/sections/findSectionsByTitle.js";

function titlesOf(source: string): string[] {
  return parseLatexSections(source).map((section) => section.title);
}

function sectionNamed(source: string, title: string) {
  const [section] = findSectionsByTitle(parseLatexSections(source), title);
  if (!section) throw new Error(`no section titled ${title}`);
  return section;
}

describe("section titles", () => {
  it("reads a title over two lines, after a short title, and after a line that ends in %", () => {
    expect(titlesOf("\\section{Heterogeneous Effects\n  under Staggered Adoption}")).toEqual([
      "Heterogeneous Effects under Staggered Adoption",
    ]);
    expect(titlesOf("\\section[Short]\n{A Long Title}")).toEqual(["A Long Title"]);
    expect(titlesOf("\\section{%\nMethods}")).toEqual(["Methods"]);
  });

  it("takes a macro's own \\section{#1} for no heading, and a brace nobody closed for one heading", () => {
    expect(titlesOf("\\newcommand{\\mysec}[1]{\\section{#1}}\n\\section{Intro}")).toEqual(["Intro"]);
    expect(titlesOf("\\section{Broken\ntext\n\\section{Next}\n")).toEqual(["", "Next"]);
  });

  it("does not count headings TeX never reads", () => {
    const source =
      "\\iffalse\n\\section{Old}\n\\fi\n\\section{Live}\nT.\n\\end{document}\n\\section{Leftover}";
    expect(titlesOf(source)).toEqual(["Live"]);
  });
});

describe("where a section ends", () => {
  it("keeps the environment around the last section when that section is replaced", () => {
    const source = "\\begin{appendices}\n\\section{Proofs}\nOld.\n\\end{appendices}\n\\end{document}";
    expect(replaceSectionText(source, sectionNamed(source, "Proofs"), "\\section{Proofs}\nNew.")).toBe(
      "\\begin{appendices}\n\\section{Proofs}\nNew.\n\\end{appendices}\n\\end{document}",
    );
  });

  it("ends before an environment that holds the next section", () => {
    const source =
      "\\section{Conclusion}\nC.\n\\begin{appendices}\n\\section{Proofs}\nP.\n\\end{appendices}\n";
    expect(extractSectionText(source, sectionNamed(source, "Conclusion"))).toBe("\\section{Conclusion}\nC.");
  });

  it("reads on after a one-line verbatim", () => {
    const source =
      "\\section{Syntax}\nWrite \\begin{verbatim}x\\end{verbatim}\nto assign.\n\\section{Results}\nR.";
    expect(extractSectionText(source, sectionNamed(source, "Syntax"))).toBe(
      "\\section{Syntax}\nWrite \\begin{verbatim}x\\end{verbatim}\nto assign.",
    );
  });
});

describe("findSectionsByTitle", () => {
  const source = [
    "\\section{Study 1}",
    "\\subsection{Results}",
    "\\section{Study 2}",
    "\\subsection{Results}",
    "\\subsection{Results in detail}",
  ].join("\n");
  const sections = parseLatexSections(source);
  const linesOf = (title: string) => findSectionsByTitle(sections, title).map((section) => section.startLine);

  it("gives every section a repeated title can mean, and one for a path to it", () => {
    expect(linesOf("Results")).toEqual([2, 4]);
    expect(linesOf("study 2 > results")).toEqual([4]);
    expect(linesOf("in detail")).toEqual([5]);
    expect(linesOf("Discussion")).toEqual([]);
  });

  it("names every section so that the name finds it alone", () => {
    const repeated = parseLatexSections(
      "\\section{Results}\n\\section{Study}\n\\subsection{Results}\n\\section{Results}\n\\section{Result}",
    );
    for (const all of [sections, repeated]) {
      for (const section of all) {
        expect(findSectionsByTitle(all, describeSectionPlace(all, section))).toEqual([section]);
      }
    }
  });

  it("finds nothing when the lines are no longer those of the title", () => {
    expect(linesOf("Study 2 > Results (lines 3-4)")).toEqual([]);
  });

  it("reads lines in parentheses as part of a title that has them", () => {
    const listing = parseLatexSections("\\section{Listing (lines 9-12)}\n\\section{Listing}");
    expect(findSectionsByTitle(listing, "Listing (lines 9-12)").map(({ startLine }) => startLine)).toEqual([
      1,
    ]);
  });
});
