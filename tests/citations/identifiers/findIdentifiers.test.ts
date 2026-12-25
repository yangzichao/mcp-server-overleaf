import { describe, expect, it } from "vitest";

import { findArxivId, findDoi } from "../../../src/citations/identifiers/findIdentifiers.js";
import type { BibliographyRecord } from "../../../src/citations/parseBibliographyRecords.js";

function recordWith(fields: Record<string, string>): BibliographyRecord {
  return {
    key: "k",
    entryType: "article",
    location: { path: "refs.bib", line: 1 },
    fields: new Map(Object.entries(fields)),
  };
}

describe("findDoi", () => {
  it("finds a DOI in the doi field in any common spelling, or in a doi.org URL", () => {
    expect(findDoi(recordWith({ doi: "https://doi.org/10.1145/3065386" }))).toBe("10.1145/3065386");
    expect(findDoi(recordWith({ doi: "doi:10.1038/nature14539" }))).toBe("10.1038/nature14539");
    expect(findDoi(recordWith({ url: "https://dx.doi.org/10.1000/xyz123" }))).toBe("10.1000/xyz123");
    expect(findDoi(recordWith({ doi: "not a doi" }))).toBeUndefined();
  });

  it.each([
    ["10.1007/978-3-319-24574-4\\_28", "10.1007/978-3-319-24574-4_28"],
    ["10.1007/978-3-319-24574-4{\\_}28", "10.1007/978-3-319-24574-4_28"],
    ["doi.org/10.1145/3292500.3330701", "10.1145/3292500.3330701"],
    ["https://www.doi.org/10.1145/3292500.3330701", "10.1145/3292500.3330701"],
    [
      "10.1175/1520-0493(1963)091\\textless0099:GCEWTP\\textgreater2.3.CO;2",
      "10.1175/1520-0493(1963)091<0099:GCEWTP>2.3.CO;2",
    ],
    [
      "10.1002/(SICI)1097-0258(19980815)17:15\\%3C1661::AID-SIM968\\%3E3.0.CO;2-2",
      "10.1002/(SICI)1097-0258(19980815)17:15<1661::AID-SIM968>3.0.CO;2-2",
    ],
  ])("reads %s as doi.org knows it", (written, doi) => {
    expect(findDoi(recordWith({ doi: written }))).toBe(doi);
  });
});

describe("findArxivId", () => {
  it("finds an arXiv id in eprint, a URL, or the journal field", () => {
    expect(findArxivId(recordWith({ eprint: "1706.03762", archiveprefix: "arXiv" }))).toBe("1706.03762");
    expect(findArxivId(recordWith({ url: "https://arxiv.org/pdf/1706.03762v5.pdf" }))).toBe("1706.03762v5");
    expect(findArxivId(recordWith({ journal: "arXiv preprint arXiv:hep-th/9901001" }))).toBe(
      "hep-th/9901001",
    );
  });

  it.each([
    [{ eprint: "1706.03762", primaryclass: "cs.CL" }],
    [{ eprint: "1706.03762 [cs]", archiveprefix: "arXiv" }],
    [{ journal: "CoRR", volume: "abs/1706.03762" }],
    [{ journal: "arXiv preprint", volume: "1706.03762" }],
    [{ publisher: "arXiv", number: "arXiv:1706.03762" }],
    [{ url: "https://arxiv.org/html/1706.03762" }],
    [{ url: "https://arxiv.org/abs/1706.03762?context=cs" }],
  ])("finds the id in %o", (fields) => {
    expect(findArxivId(recordWith(fields as Record<string, string>))).toBe("1706.03762");
  });

  it("does not take another archive's id, or a journal's volume, for an arXiv id", () => {
    expect(findArxivId(recordWith({ eprint: "2011.12345", eprinttype: "jstor" }))).toBeUndefined();
    expect(findArxivId(recordWith({ journal: "Nature", volume: "1706.03762" }))).toBeUndefined();
  });
});
