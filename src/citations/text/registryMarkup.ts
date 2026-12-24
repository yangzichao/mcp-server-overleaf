const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: "\u00a0",
};

function codePointText(code: number, whole: string): string {
  return Number.isInteger(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
}

/** Crossref titles carry their markup entity-encoded, as `&lt;italic&gt;E. coli&lt;/italic&gt;`. */
export function decodeHtmlEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, name: string) => {
    if (/^#x/i.test(name)) return codePointText(Number.parseInt(name.slice(2), 16), whole);
    if (name.startsWith("#")) return codePointText(Number(name.slice(1)), whole);
    return NAMED_ENTITIES[name.toLowerCase()] ?? whole;
  });
}

const TAG_PATTERN = /<\/?[A-Za-z][\w:.-]*(?:\s[^<>]*)?\/?>/g;

/** Removing a tag can join the text on either side into a new one, so remove until none is left. */
export function removeTags(text: string): string {
  let previous: string;
  let current = text;
  do {
    previous = current;
    current = current.replace(TAG_PATTERN, "");
  } while (current !== previous);
  return current;
}

/** A registry's title as plain text, for comparing and for showing. */
export function plainRegistryText(text: string): string {
  return removeTags(decodeHtmlEntities(text)).replace(/\s+/g, " ").trim();
}
