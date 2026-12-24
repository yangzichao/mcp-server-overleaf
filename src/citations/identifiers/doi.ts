const DOI_SHAPE = /^10\.\d{4,9}\/\S+$/;
const DOI_LINK_PREFIX = /^(?:https?:\/\/)?(?:www\.|dx\.)?doi\.org\//i;
const DOI_LABEL = /^doi:\s*/i;
const PERCENT_ENCODED = /%[0-9a-f]{2}/i;

/** The characters LaTeX makes people escape in a DOI, as in `978-3-319-24574-4\_28`. */
function withoutLatexEscapes(written: string): string {
  return written
    .replace(/\\textless(?![A-Za-z])(?:\{\}|\s+)?|\$<\$/g, "<")
    .replace(/\\textgreater(?![A-Za-z])(?:\{\}|\s+)?|\$>\$/g, ">")
    .replace(/\\textunderscore(?![A-Za-z])(?:\{\}|\s+)?/g, "_")
    .replace(/[{}]/g, "")
    .replace(/\\([_%&#$])/g, "$1")
    .trim();
}

function percentDecoded(written: string): string {
  if (!PERCENT_ENCODED.test(written)) return written;
  try {
    return decodeURIComponent(written);
  } catch {
    return written;
  }
}

/** The DOI a doi.org link points at, whichever way the link is written. */
export function readDoiLink(written: string): string | undefined {
  const link = withoutLatexEscapes(written);
  if (!DOI_LINK_PREFIX.test(link)) return undefined;
  const doi = percentDecoded(link.replace(DOI_LINK_PREFIX, ""));
  return DOI_SHAPE.test(doi) ? doi : undefined;
}

/** A DOI written bare, after `doi:`, or as a link, and with or without LaTeX's escapes. */
export function readDoi(written: string): string | undefined {
  const unlabelled = withoutLatexEscapes(written).replace(DOI_LABEL, "");
  if (DOI_LINK_PREFIX.test(unlabelled)) return readDoiLink(unlabelled);
  const doi = percentDecoded(unlabelled);
  return DOI_SHAPE.test(doi) ? doi : undefined;
}
