import type { BibliographyRecord } from "../parseBibliographyRecords.js";
import { findLabelledArxivId, readArxivId, readArxivLink } from "./arxivId.js";
import { readDoi, readDoiLink } from "./doi.js";

/**
 * The identifiers an entry can be looked up by. A DOI is the strongest: it names exactly one
 * work. An arXiv id is next. Without either, only the title is left to search for.
 */

export function findDoi(record: BibliographyRecord): string | undefined {
  return readDoi(record.fields.get("doi") ?? "") ?? readDoiLink(record.fields.get("url") ?? "");
}

function plainField(record: BibliographyRecord, field: string): string {
  return (record.fields.get(field) ?? "").replace(/[{}]/g, "").trim();
}

/** No other archive's ids have this shape, so an `eprint` that names no archive can be told. */
function findEprintId(record: BibliographyRecord): string | undefined {
  const archive = plainField(record, "archiveprefix") || plainField(record, "eprinttype");
  if (archive !== "" && archive.toLowerCase() !== "arxiv") return undefined;
  return readArxivId(plainField(record, "eprint"));
}

/** DBLP writes `journal = {CoRR}, volume = {abs/1706.03762}`, others `arXiv preprint` and the bare id. */
function findIdInJournalVolume(record: BibliographyRecord): string | undefined {
  if (!/\b(?:corr|arxiv)\b/i.test(plainField(record, "journal"))) return undefined;
  return readArxivId(plainField(record, "volume").replace(/^abs\//i, ""));
}

const FIELDS_THAT_NAME_AN_ID = ["journal", "note", "howpublished", "number", "volume"];

export function findArxivId(record: BibliographyRecord): string | undefined {
  const written =
    findEprintId(record) ?? readArxivLink(plainField(record, "url")) ?? findIdInJournalVolume(record);
  if (written) return written;
  for (const field of FIELDS_THAT_NAME_AN_ID) {
    const labelled = findLabelledArxivId(plainField(record, field));
    if (labelled) return labelled;
  }
  return undefined;
}
