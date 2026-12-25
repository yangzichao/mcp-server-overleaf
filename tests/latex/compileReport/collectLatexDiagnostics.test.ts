import { describe, expect, it } from "vitest";

import { collectLatexDiagnostics } from "../../../src/latex/compileReport/collectLatexDiagnostics.js";

describe("collectLatexDiagnostics", () => {
  it("picks LaTeX errors and the warnings a reader acts on", () => {
    const diagnostics = collectLatexDiagnostics(
      [
        "(./main.tex",
        "./main.tex:3: Undefined control sequence.",
        "! Emergency stop.",
        "LaTeX Warning: Citation `smith2020' on page 1 undefined on input line 9.",
        "Overfull \\hbox (2.0pt too wide) in paragraph at lines 4--5",
        "Output written on main.pdf (1 page).",
      ].join("\n"),
    );
    expect(diagnostics.errorLines).toEqual([
      "./main.tex:3: Undefined control sequence.",
      "! Emergency stop.",
    ]);
    expect(diagnostics.warningLines).toHaveLength(2);
  });

  it("puts what is missing from the PDF before other warnings and wide boxes, each once", () => {
    const { warningLines } = collectLatexDiagnostics(
      [
        "Overfull \\hbox (2.0pt too wide) in paragraph at lines 4--5",
        "LaTeX Font Warning: Font shape `T1/cmr/m/scit' undefined",
        "Package hyperref Warning: Token not allowed in a PDF string",
        "Missing character: There is no 你 in font cmr10!",
        "Missing character: There is no 你 in font cmr10!",
        "LaTeX Warning: Reference `sec:a' on page 1 undefined on input line 9.",
        "LaTeX Warning: Label `x' multiply defined.",
      ].join("\n"),
    );
    expect(warningLines).toEqual([
      "LaTeX Warning: Reference `sec:a' on page 1 undefined on input line 9.",
      "LaTeX Warning: Label `x' multiply defined.",
      "Missing character: There is no 你 in font cmr10!",
      "LaTeX Font Warning: Font shape `T1/cmr/m/scit' undefined",
      "Package hyperref Warning: Token not allowed in a PDF string",
      "Overfull \\hbox (2.0pt too wide) in paragraph at lines 4--5",
    ]);
  });

  it("joins the lines TeX broke after 79 characters", () => {
    const message =
      "LaTeX Warning: Citation `a-very-long-citation-key-that-does-not-fit-2020' on page 12 undefined on input line 345.";
    const error =
      "./sections/a-folder-with-a-long-name/and-a-file-with-a-long-name-as-well.tex:12: Undefined control sequence.";
    const broken = [message, error].map((line) => `${line.slice(0, 79)}\n${line.slice(79)}`).join("\n");
    expect(collectLatexDiagnostics(broken)).toEqual({ errorLines: [error], warningLines: [message] });
  });

  it("does not join a message to a line that happens to be 79 characters long", () => {
    const fullLine = "x".repeat(79);
    for (const error of ["! Emergency stop.", "./main.tex:2: Undefined control sequence."]) {
      expect(collectLatexDiagnostics(`${fullLine}\n${error}`).errorLines).toEqual([error]);
    }
  });

  it("does not take the port of a link for a line number", () => {
    expect(collectLatexDiagnostics("text http://a.example.com:80: x").errorLines).toEqual([]);
  });

  it("recognises BibTeX's errors and warnings", () => {
    const diagnostics = collectLatexDiagnostics(
      [
        "I couldn't open database file refs.bib",
        "I found no \\citation commands---while reading file main.aux",
        "Repeated entry---line 9 of file refs.bib",
        'Warning--I didn\'t find a database entry for "lee2021"',
        "(There were 3 error messages)",
      ].join("\n"),
    );
    expect(diagnostics.errorLines).toEqual([
      "I couldn't open database file refs.bib",
      "I found no \\citation commands---while reading file main.aux",
      "Repeated entry---line 9 of file refs.bib",
    ]);
    expect(diagnostics.warningLines).toEqual(['Warning--I didn\'t find a database entry for "lee2021"']);
  });

  it("recognises biber's messages on the console and in its log", () => {
    const diagnostics = collectLatexDiagnostics(
      [
        "INFO - This is Biber 2.19",
        "WARN - Duplicate entry key 'smith2020' in file 'refs.bib', skipping ...",
        "[211] Utils.pm:411> ERROR - Cannot find 'refs.bib'!",
      ].join("\n"),
    );
    expect(diagnostics.errorLines).toEqual(["[211] Utils.pm:411> ERROR - Cannot find 'refs.bib'!"]);
    expect(diagnostics.warningLines).toEqual([
      "WARN - Duplicate entry key 'smith2020' in file 'refs.bib', skipping ...",
    ]);
  });
});
