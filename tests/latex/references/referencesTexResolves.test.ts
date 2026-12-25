import { describe, expect, it } from "vitest";

import { checkProjectReferences } from "../../../src/latex/references/checkProjectReferences.js";
import { countReferenceProblems } from "../../../src/latex/references/referenceCheckReport.js";
import { inMemoryProject } from "../support/inMemoryProject.js";

function document(body: string, preamble = ""): string {
  return `\\documentclass{article}\n${preamble}\n\\begin{document}\n${body}\n\\end{document}\n`;
}

const ENTRY = "@article{smith2020, title={X}}\n";

/** Documents that compile without a warning, each of which was once reported as broken. */
const SOUND_DOCUMENTS: ReadonlyArray<readonly [string, Record<string, string>]> = [
  [
    "IEEE's journal abbreviations next to the document's own .bib",
    {
      "main.tex": document("\\cite{smith2020}\\bibliography{IEEEabrv,refs}"),
      "refs.bib": ENTRY,
    },
  ],
  [
    "files every TeX distribution has",
    { "main.tex": document("\\includegraphics{example-image-a}", "\\input{glyphtounicode}") },
  ],
  [
    "\\input without braces",
    { "main.tex": document("\\input method\n\\ref{sec:m}"), "method.tex": "\\label{sec:m}" },
  ],
  [
    "a listing whose options run over several lines",
    {
      "main.tex": document(
        "\\begin{lstlisting}[language=Python,\n  label={lst:a}]\nx\n\\end{lstlisting}\n\\ref{lst:a}",
      ),
    },
  ],
  [
    "a percent sign in \\url and \\verb before a label",
    {
      "main.tex": document(
        "\\url{https://ex.org/a%20b} \\label{a}\n\\verb|%| \\label{b}\n\\ref{a}\\ref{b}\\cref{a,b}",
      ),
    },
  ],
  [
    "an old draft after \\end{document} and one in \\iffalse",
    {
      "main.tex": `${document("\\iffalse\\label{a}\\ref{gone}\\fi\\label{a}\\ref{a}")}\\label{a}\\ref{gone}\\input{gone}`,
    },
  ],
  [
    "labels of another document, read with xr",
    {
      "main.tex": document(
        "\\ref{S-proof}\\ref{T-1}",
        "\\externaldocument[S-]{supp}\\externaldocument[T-]{gone}",
      ),
      "supp.tex": document("\\label{proof}"),
    },
  ],
  [
    "a .bib file that the document writes itself",
    {
      "main.tex": `\\begin{filecontents}{refs.bib}\n${ENTRY}\\end{filecontents}\n${document("\\cite{smith2020}\\bibliography{refs}")}`,
    },
  ],
  [
    "a key BibTeX finds in another case",
    { "main.tex": document("\\cite{Smith2020}\\bibliography{refs}"), "refs.bib": ENTRY },
  ],
  [
    "a second bibliography made with multibib",
    {
      "main.tex": document(
        "\\cite{smith2020}\\bibliography{refs}\\citeS{b}\\bibliographyS{supp}",
        "\\newcites{S}{Supplement}",
      ),
      "refs.bib": ENTRY,
      "supp.bib": "@article{b, title={Y}}\n",
    },
  ],
  [
    "text that citation commands print and keys they take later",
    {
      "main.tex": document(
        "\\citetext{personal communication}\\volcite{2}[5]{smith2020}\\renewcommand\\citeleft{(}\\bibliography{refs}",
      ),
      "refs.bib": ENTRY,
    },
  ],
];

describe("references TeX resolves", () => {
  it.each(SOUND_DOCUMENTS)("reports no problem for %s", async (_, files) => {
    const report = await checkProjectReferences(inMemoryProject(files), "main.tex");
    expect(countReferenceProblems(report)).toBe(0);
    expect(report.unusedLabels).toEqual([]);
    expect(report.unusedBibliographyEntries).toEqual([]);
  });

  it("resolves paths from the main file's folder, where Overleaf runs latexmk", async () => {
    const project = inMemoryProject(
      {
        "paper/main.tex": document("\\input{sections/intro}\\bibliography{refs}"),
        "paper/sections/intro.tex":
          "\\input{sections/defs}\\includegraphics{figures/a}\\ref{d}\\cite{smith2020}",
        "paper/sections/defs.tex": "\\label{d}",
        "paper/refs.bib": ENTRY,
      },
      ["paper/figures/a.pdf"],
    );
    const report = await checkProjectReferences(project, "paper/main.tex");
    expect(countReferenceProblems(report)).toBe(0);
    expect(report.checkedFiles).toEqual([
      "paper/main.tex",
      "paper/sections/intro.tex",
      "paper/sections/defs.tex",
    ]);
  });

  it("still finds an unknown key after apacite's angle brackets and next to a one-line verbatim", async () => {
    const project = inMemoryProject({
      "main.tex": document(
        "\\begin{verbatim}x\\end{verbatim}\n\\ref{nowhere}\\cite<e.g.,>[p.~2]{nobody}\\bibliography{refs}",
      ),
      "refs.bib": ENTRY,
    });
    const report = await checkProjectReferences(project, "main.tex");
    expect(report.undefinedReferences.map(({ key }) => key)).toEqual(["nowhere"]);
    expect(report.undefinedCitations.map(({ key }) => key)).toEqual(["nobody"]);
  });
});
