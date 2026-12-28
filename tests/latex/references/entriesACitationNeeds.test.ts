import { describe, expect, it } from "vitest";

import { checkProjectReferences } from "../../../src/latex/references/checkProjectReferences.js";
import { inMemoryProject } from "../support/inMemoryProject.js";

function checkBiblatexPaper(citations: string, bibliography: string) {
  const files = {
    "main.tex": `\\usepackage{biblatex}\\addbibresource{refs.bib}\n${citations}\n`,
    "refs.bib": bibliography,
  };
  return checkProjectReferences(inMemoryProject(files), "main.tex");
}

function checkBibtexPaper(citations: string, bibliography: string) {
  const files = { "main.tex": `${citations}\n\\bibliography{refs}\n`, "refs.bib": `${bibliography}\n\n` };
  return checkProjectReferences(inMemoryProject(files), "main.tex");
}

const keysOf = (found: ReadonlyArray<{ readonly key: string }>) => found.map(({ key }) => key);

describe("the entries a biblatex citation finds", () => {
  it("are found by each key in ids, in its exact letter case", async () => {
    const report = await checkBiblatexPaper("\\cite{old2019,Old2019}", "@misc{new, ids = {older, old2019}}");
    expect(keysOf(report.undefinedCitations)).toEqual(["Old2019"]);
    expect(report.unusedBibliographyEntries).toEqual([]);
  });

  it("have their own key before another entry's ids", async () => {
    const report = await checkBiblatexPaper("\\cite{a}", "@misc{b, ids = {a}}\n@misc{a, title = {A}}");
    expect(report.unusedBibliographyEntries).toEqual(["b"]);
  });

  it("are two when their keys differ only in letter case, which BibTeX takes for one key", async () => {
    const twoCases = "@misc{smith, title = {A}}\n@misc{Smith, title = {B}}";
    const read = await checkBiblatexPaper("\\cite{smith,Smith}", twoCases);
    expect([read.duplicateBibliographyKeys, read.undefinedCitations]).toEqual([[], []]);
    expect(keysOf((await checkBibtexPaper("\\cite{smith}", twoCases)).duplicateBibliographyKeys)).toEqual([
      "smith",
    ]);
  });

  it("are not found by ids when BibTeX reads the file", async () => {
    const report = await checkBibtexPaper("\\cite{old2019}", "@misc{new, ids = {old2019}}");
    expect(keysOf(report.undefinedCitations)).toEqual(["old2019"]);
  });
});

describe("an entry a cited entry needs", () => {
  it.each([
    ["crossref", "@inproceedings{cited, crossref = {needed}}"],
    ["xref", "@inbook{cited, xref = {needed}}"],
    ["related", "@book{cited, related = {other, needed}}\n@book{other, title = {O}}"],
    ["entryset", "@set{cited, entryset = {needed, other}}\n@book{other, title = {O}}"],
    ["crossref of a crossref", "@inbook{cited, crossref = {middle}}\n@book{middle, crossref = {needed}}"],
    ["crossref of an xdata entry", "@book{cited, xdata = {shared}}\n@xdata{shared, crossref = {needed}}"],
  ])("through %s is not listed as never cited", async (_field, entries) => {
    const report = await checkBiblatexPaper("\\cite{cited}", `${entries}\n@book{needed, title = {N}}`);
    expect(report.unusedBibliographyEntries).toEqual([]);
  });

  it("is listed when only an entry nobody cites needs it", async () => {
    const entries = "@misc{cited}\n@inbook{uncited, crossref = {parent}}\n@book{parent, title = {P}}";
    const report = await checkBibtexPaper("\\cite{cited}", entries);
    expect(report.unusedBibliographyEntries).toEqual(["uncited", "parent"]);
  });

  it("is found by BibTeX whatever the letter case of the crossref", async () => {
    const entries = "@inbook{cited, crossref = {Parent}}\n@book{parent, title = {P}}";
    expect((await checkBibtexPaper("\\cite{cited}", entries)).unusedBibliographyEntries).toEqual([]);
  });

  it("does not loop when two entries name each other", async () => {
    const entries = "@book{a, related = {b}}\n@book{b, related = {a}}";
    expect((await checkBiblatexPaper("\\cite{a}", entries)).unusedBibliographyEntries).toEqual([]);
  });
});

it("a \\bibitem key matches a citation only in the same letter case, as in LaTeX", async () => {
  const main = "\\cite{Smith,x}\n\\begin{thebibliography}{9}\\bibitem{smith} A\\bibitem{x} B\\bibitem{X} C";
  const report = await checkProjectReferences(inMemoryProject({ "main.tex": main }), "main.tex");
  expect(report.undefinedCitations).toMatchObject([{ key: "Smith", differsOnlyInCaseFrom: "smith" }]);
  expect(report.duplicateBibliographyKeys).toEqual([]);
  expect(report.unusedBibliographyEntries).toEqual(["smith", "X"]);
});
