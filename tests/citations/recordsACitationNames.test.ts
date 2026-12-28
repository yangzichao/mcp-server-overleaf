import { describe, expect, it } from "vitest";

import { collectCitedRecords } from "../../src/citations/collectCitedRecords.js";
import { inMemoryProject } from "../latex/support/inMemoryProject.js";

const BIBLATEX_FILE = [
  "@article{first, ids = {oldname}, title = {First}}",
  "@article{second, title = {Second}}",
  "@set{both, entryset = {first, second}}",
  "@xdata{shared, publisher = {P}}",
].join("\n");

function biblatexPaper(citations: string) {
  return inMemoryProject({
    "main.tex": `\\usepackage{biblatex}\\addbibresource{refs.bib}\n${citations}\n`,
    "refs.bib": BIBLATEX_FILE,
  });
}

describe("the records to look up for a biblatex paper", () => {
  it("are the members of a cited @set, each once", async () => {
    const cited = await collectCitedRecords(biblatexPaper("\\cite{second,both}"), "main.tex");
    expect(cited.records.map((record) => record.key)).toEqual(["second", "first"]);
    expect(cited.keysWithoutEntries).toEqual([]);
  });

  it("are found by a key in ids", async () => {
    const cited = await collectCitedRecords(biblatexPaper("\\cite{oldname}"), "main.tex");
    expect(cited.records.map((record) => record.key)).toEqual(["first"]);
    expect(cited.recordsNamed("oldname")).toEqual(cited.records);
  });

  it("leave out @xdata, which prints nothing, when \\nocite{*} cites every entry", async () => {
    const cited = await collectCitedRecords(biblatexPaper("\\nocite{*}"), "main.tex");
    expect(cited.records.map((record) => record.key)).toEqual(["first", "second"]);
  });
});
