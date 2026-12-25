const NEW_SHAPE = String.raw`\d{4}\.\d{4,5}(?:v\d+)?`;
const OLD_SHAPE = String.raw`[a-z-]+(?:\.[a-z]{2})?/\d{7}(?:v\d+)?`;
const SHAPES = `${NEW_SHAPE}|${OLD_SHAPE}`;

const NEW_ID = new RegExp(`^${NEW_SHAPE}$`, "i");
const OLD_ID = /^([a-z-]+)(\.[a-z]{2})?(\/\d{7}(?:v\d+)?)$/i;
const LINK = /arxiv\.org\/(?:abs|pdf|html)\/([^\s?#]+)/i;
const END_OF_LINK = /(?:\.pdf)?\/?$/i;
const LABELLED = new RegExp(String.raw`arXiv:\s*(${SHAPES})`, "i");
/** `1706.03762 [cs]`, as arXiv's own listing and Zotero write it. */
const SUBJECT_AFTER_ID = /\[[^[\]]*\]$/;

/** The id as arXiv writes it, whatever case it was given in: `V2`, `HEP-TH/...` or `math.gt/...`. */
export function readArxivId(written: string): string | undefined {
  const candidate = written
    .trim()
    .replace(/^arxiv\s*:?\s*/i, "")
    .replace(SUBJECT_AFTER_ID, "")
    .trimEnd();
  if (NEW_ID.test(candidate)) return candidate.toLowerCase();
  const old = OLD_ID.exec(candidate);
  if (!old) return undefined;
  const [, archive = "", subjectClass = "", number = ""] = old;
  return `${archive.toLowerCase()}${subjectClass.toUpperCase()}${number.toLowerCase()}`;
}

export function readArxivLink(written: string): string | undefined {
  return readArxivId((LINK.exec(written)?.[1] ?? "").replace(END_OF_LINK, ""));
}

/** An id that text names as `arXiv:1706.03762`. */
export function findLabelledArxivId(text: string): string | undefined {
  return readArxivId(LABELLED.exec(text)?.[1] ?? "");
}
