import { describe, expect, it } from "vitest";

import { readSectionByTitle } from "../../../src/tools/reading/readSectionByTitle.js";

const PAPER = [
  "\\section{Study 1}",
  "\\subsection{Results}",
  "First.",
  "\\section{Study 2}",
  "\\subsection{Results}",
  "Second.",
].join("\n");

describe("readSectionByTitle", () => {
  it("refuses a title two sections share and says how to name each", () => {
    expect(() => readSectionByTitle("main.tex", PAPER, "Results")).toThrow(
      '"Results" matches 2 sections in main.tex, so none was chosen: Study 1 > Results (lines 2-3); Study 2 > Results (lines 5-6).',
    );
  });

  it("reads the section a path names", () => {
    expect(readSectionByTitle("main.tex", PAPER, "Study 2 > Results")).toBe("\\subsection{Results}\nSecond.");
  });
});
