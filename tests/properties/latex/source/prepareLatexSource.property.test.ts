import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { maskLatexSource, prepareLatexSource } from "../../../../src/latex/source/prepareLatexSource.js";
import { latexDocument, latexLine, latexTextWithLineBreaksAnywhere } from "../../support/latexArbitraries.js";

const HIDING_FRAGMENTS = [
  "\\iffalse",
  "\\iftrue",
  "\\ifx",
  "\\newif\\ifdraft",
  "\\else",
  "\\fi",
  "\\verb|%|",
  "\\verb",
  "\\lstinline{%}",
  "\\mintinline{c}{%}",
  "\\url{a%b}",
  "\\href{a%b}{text}",
  "\\endinput",
  "\\begin{filecontents}{a.bib}",
  "\\end{filecontents}",
  "\\begin{lstlisting}",
  "\\end{lstlisting}",
  "\n",
] as const;

/** Every construct that can hide text, opened, closed and nested in any order. */
const documentWithHiddenText = fc
  .array(fc.oneof(latexTextWithLineBreaksAnywhere, fc.constantFrom(...HIDING_FRAGMENTS)), { maxLength: 12 })
  .map((pieces) => pieces.join(""));
const anySource = fc.oneof(latexDocument, documentWithHiddenText);

function hasUnescapedPercent(line: string): boolean {
  for (let index = 0; index < line.length; index += 1) {
    if (line[index] === "\\") index += 1;
    else if (line[index] === "%") return true;
  }
  return false;
}

function isSubsequence(shorter: string, longer: string): boolean {
  let matched = 0;
  for (let index = 0; index < longer.length; index += 1) {
    if (longer[index] === shorter[matched]) matched += 1;
  }
  return matched === shorter.length;
}

describe("prepareLatexSource properties", () => {
  it("removes a comment from its percent sign on and keeps the text before it", () => {
    const plainLine = latexLine.filter((line) => !line.includes("\\"));
    fc.assert(
      fc.property(plainLine, (line) => {
        const [beforeComment = ""] = line.split("%");
        expect(prepareLatexSource(line)).toBe(beforeComment);
        expect(hasUnescapedPercent(prepareLatexSource(line))).toBe(false);
      }),
    );
  });

  it("keeps a document that hides nothing whole", () => {
    fc.assert(
      fc.property(latexDocument, (source) => {
        fc.pre(!/%|\\(?:begin|end|if|verb|endinput)/.test(source));
        expect(prepareLatexSource(source)).toBe(source);
      }),
    );
  });

  it("keeps every newline, so line numbers in the prepared text are the file's", () => {
    fc.assert(
      fc.property(anySource, (source) => {
        expect(prepareLatexSource(source).split("\n")).toHaveLength(source.split("\n").length);
      }),
    );
  });

  it("only ever leaves text out, on each line", () => {
    fc.assert(
      fc.property(anySource, (source) => {
        const originalLines = source.split("\n");
        prepareLatexSource(source)
          .split("\n")
          .forEach((preparedLine, index) => {
            expect(isSubsequence(preparedLine, originalLines[index] ?? "")).toBe(true);
          });
      }),
    );
  });

  it("is idempotent", () => {
    fc.assert(
      fc.property(anySource, (source) => {
        const prepared = prepareLatexSource(source);
        expect(prepareLatexSource(prepared)).toBe(prepared);
      }),
    );
  });
});

describe("maskLatexSource properties", () => {
  it("keeps every character where it was or turns it into a space", () => {
    fc.assert(
      fc.property(anySource, (source) => {
        const masked = maskLatexSource(source);
        expect(masked).toHaveLength(source.length);
        for (let index = 0; index < source.length; index += 1) {
          if (masked[index] !== source[index]) expect(masked[index]).toBe(" ");
        }
      }),
    );
  });

  it("reads the same text as prepareLatexSource", () => {
    fc.assert(
      fc.property(anySource, (source) => {
        expect(maskLatexSource(source).replace(/\s/g, "")).toBe(
          prepareLatexSource(source).replace(/\s/g, ""),
        );
      }),
    );
  });
});
