import { readArxivId, readArxivLink } from "../identifiers/arxivId.js";
import { readDoi } from "../identifiers/doi.js";

/**
 * What a citation query names: a DOI, an arXiv paper, or neither, in which case it is free
 * text to search for. Identifiers are recognised in the forms people paste: bare, with a
 * `doi:` or `arXiv:` prefix, or as a doi.org or arxiv.org link.
 */

export type ClassifiedCitationQuery =
  | { readonly kind: "doi"; readonly doi: string }
  | { readonly kind: "arxiv"; readonly arxivId: string }
  | { readonly kind: "text"; readonly text: string };

/** arXiv's own DOIs, registered with DataCite, name the same paper as the id inside them. */
const ARXIV_DOI_PATTERN = /^10\.48550\/arxiv\.(.+)$/i;

export function classifyCitationQuery(query: string): ClassifiedCitationQuery {
  const trimmed = query.trim();
  const doi = readDoi(trimmed);
  if (doi !== undefined) {
    const arxivId = readArxivId(ARXIV_DOI_PATTERN.exec(doi)?.[1] ?? "");
    return arxivId ? { kind: "arxiv", arxivId } : { kind: "doi", doi };
  }
  const arxivId = readArxivLink(trimmed) ?? readArxivId(trimmed);
  return arxivId ? { kind: "arxiv", arxivId } : { kind: "text", text: trimmed.replace(/\s+/g, " ") };
}
