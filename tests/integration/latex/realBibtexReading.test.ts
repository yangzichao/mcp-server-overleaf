import { execFile } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import fc from "fast-check";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { BIBTEX_READING_RULES } from "../../../src/latex/bibliography/bibliographyReadingRules.js";
import { scanBibliographyFiles } from "../../../src/latex/bibliography/scanBibliographyFiles.js";
import { shouldRunTexTests } from "../../support/texAvailability.js";

const execFileAsync = promisify(execFile);

/** Writes the key of each entry BibTeX read, one a line, and sorts nothing. */
const STYLE_THAT_LISTS_KEYS = `ENTRY { title } { } { }
FUNCTION {list.key} { cite$ write$ newline$ }
FUNCTION {default.type} { list.key }
READ
ITERATE {call.type$}
`;

const WRITTEN_PIECES = [
  '@article{first,\n  title = {A {Deep} title},\n  author = "Ann Bee" # { and } # "C D",\n  year = 2020\n}\n',
  "@string{acm = {ACM}}\n",
  "@inproceedings(second,\n  title={T}, publisher = acm,\n  year={2019},\n)\n",
  "@comment{ hidden @misc{third, title={x}} }\n",
  "% a line of text\n",
  "@misc{fourth, title={x@y.org}, note={50% off}}\n",
  "some words\n",
  '@preamble{"x"}\n',
];

const bibliographyWithTypingMistakes = fc
  .record({
    pieces: fc.uniqueArray(fc.constantFrom(...WRITTEN_PIECES), { minLength: 1, maxLength: 4 }),
    mistakes: fc.array(
      fc.record({
        place: fc.nat({ max: 400 }),
        removes: fc.boolean(),
        typed: fc.constantFrom(..."{},\"=@%#()' a1\n"),
      }),
      { minLength: 1, maxLength: 3 },
    ),
  })
  .map(({ pieces, mistakes }) => {
    let text = pieces.join("");
    for (const { place, removes, typed } of mistakes) {
      const at = place % (text.length + 1);
      text = text.slice(0, at) + (removes ? "" : typed) + text.slice(removes ? at + 1 : at);
    }
    return `${text}@misc{last, title={L}}\n\n`;
  });

let directory: string;

beforeAll(() => {
  directory = mkdtempSync(join(tmpdir(), "overleaf-mcp-bibtex-"));
});

afterAll(() => {
  rmSync(directory, { recursive: true, force: true });
});

let runs = 0;

async function readWithBibtex(text: string): Promise<{ errorLines: string[]; keys: string[] }> {
  runs += 1;
  const runDirectory = join(directory, String(runs));
  await mkdir(runDirectory);
  await writeFile(join(runDirectory, "refs.bib"), text);
  await writeFile(join(runDirectory, "keys.bst"), STYLE_THAT_LISTS_KEYS);
  await writeFile(
    join(runDirectory, "main.aux"),
    "\\relax\n\\citation{*}\n\\bibstyle{keys}\n\\bibdata{refs}\n",
  );
  // BibTeX exits with 2 when it reports an error in the .bib file.
  await execFileAsync("bibtex", ["main"], { cwd: runDirectory }).catch(() => undefined);
  const log = await readFile(join(runDirectory, "main.blg"), "latin1");
  const errors = log.split("\n").filter((line) => / file refs\.bib$/.test(line) && line.includes("---line "));
  return {
    errorLines: errors
      .filter((line) => !line.startsWith("Repeated entry"))
      .map((line) => (line.startsWith("Illegal end") ? "end" : (/---line (\d+)/.exec(line)?.[1] ?? line))),
    keys: (await readFile(join(runDirectory, "main.bbl"), "latin1")).split("\n").filter((key) => key !== ""),
  };
}

describe.runIf(await shouldRunTexTests())("a .bib file with typing mistakes", () => {
  it("has its errors on the lines BibTeX reports, and the entries BibTeX reads", async () => {
    await fc.assert(
      fc.asyncProperty(bibliographyWithTypingMistakes, async (text) => {
        const { entries, syntaxErrors } = scanBibliographyFiles(
          [{ path: "refs.bib", text }],
          BIBTEX_READING_RULES,
        );
        const byBibtex = await readWithBibtex(text);
        expect(
          syntaxErrors.map(({ found, location }) => (found === undefined ? "end" : String(location.line))),
        ).toEqual(byBibtex.errorLines);
        const keysInLowerCase = new Set(entries.map((entry) => entry.key.toLowerCase()));
        expect([...keysInLowerCase].sort()).toEqual(byBibtex.keys.map((key) => key.toLowerCase()).sort());
      }),
      { numRuns: 60 },
    );
  }, 120_000);
});
