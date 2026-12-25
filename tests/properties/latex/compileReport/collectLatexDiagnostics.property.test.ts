import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { collectLatexDiagnostics } from "../../../../src/latex/compileReport/collectLatexDiagnostics.js";
import { latexLine } from "../../support/latexArbitraries.js";

const logLine = fc.oneof(
  latexLine,
  fc.constantFrom(
    "! Undefined control sequence.",
    "main.tex:12: Undefined control sequence",
    "  ! Indented error",
    "LaTeX Warning: Reference `x' on page 1 undefined.",
    "Package natbib Warning: Citation `y' undefined.",
    "Overfull \\hbox (1.0pt too wide)",
    "Underfull \\vbox",
    "Warning--empty journal in smith2020",
    "I couldn't open database file refs.bib",
    "[12] Utils.pm:123> ERROR - missing file",
    "WARN - duplicate entry",
    "",
  ),
);
const compilerOutput = fc.array(logLine, { maxLength: 120 }).map((lines) => lines.join("\n"));

function isSubsequence(subsequence: readonly string[], sequence: readonly string[]): boolean {
  let cursor = 0;
  for (const item of sequence) if (cursor < subsequence.length && subsequence[cursor] === item) cursor += 1;
  return cursor === subsequence.length;
}

describe("collectLatexDiagnostics properties", () => {
  it("reports lines of the log, trimmed, errors in its order and each warning once", () => {
    fc.assert(
      fc.property(compilerOutput, (output) => {
        const trimmedLines = output.split("\n").map((line) => line.trim());
        const { errorLines, warningLines } = collectLatexDiagnostics(output);
        expect(isSubsequence(errorLines, trimmedLines)).toBe(true);
        expect(new Set(warningLines).size).toBe(warningLines.length);
        for (const warning of warningLines) expect(trimmedLines).toContain(warning);
      }),
    );
  });

  it("puts every undefined reference before every box warning", () => {
    fc.assert(
      fc.property(compilerOutput, (output) => {
        const { warningLines } = collectLatexDiagnostics(output);
        const lastUndefined = warningLines.findLastIndex((line) => line.endsWith("undefined."));
        const firstBox = warningLines.findIndex((line) => /^(?:Over|Under)full/.test(line));
        if (firstBox !== -1) expect(lastUndefined).toBeLessThan(firstBox);
      }),
    );
  });

  it("joins a message back together wherever the 79th character falls", () => {
    fc.assert(
      fc.property(fc.stringMatching(/^[a-z]{1,200}$/), (key) => {
        const message = `LaTeX Warning: Reference \`${key}' on page 1 undefined on input line 7.`;
        const broken = message.replace(/.{79}(?=.)/g, "$&\n");
        expect(collectLatexDiagnostics(broken).warningLines).toEqual([message]);
      }),
    );
  });

  it("reports every `! ` error, however much else the log holds", () => {
    fc.assert(
      fc.property(fc.array(fc.tuple(latexLine, fc.boolean()), { maxLength: 60 }), (lines) => {
        const output = lines
          .map(([line, isError]) => (isError ? `! Error ${line}` : `ok ${line.replace(/[^a-z ]/g, "")}`))
          .join("\n");
        const errorCount = lines.filter(([, isError]) => isError).length;
        expect(collectLatexDiagnostics(output).errorLines).toHaveLength(errorCount);
      }),
    );
  });
});
