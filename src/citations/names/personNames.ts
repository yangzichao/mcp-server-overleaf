import { latexToUnicode } from "../text/latexToUnicode.js";

/** Names as BibTeX reads them from an `author` or `editor` field. */

/** Splits where `separator` (a sticky pattern) matches outside braces, so `{Barnes and Noble}` stays one name. */
function splitOutsideBraces(text: string, separator: RegExp): string[] {
  const parts: string[] = [];
  let depth = 0;
  let partStart = 0;
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (character === "\\") index += 1;
    else if (character === "{") depth += 1;
    else if (character === "}") depth = Math.max(0, depth - 1);
    else if (depth === 0) {
      separator.lastIndex = index;
      const match = separator.exec(text);
      if (match && match[0] !== "") {
        parts.push(text.slice(partStart, index));
        partStart = index + match[0].length;
        index = partStart - 1;
      }
    }
  }
  parts.push(text.slice(partStart));
  return parts.map((part) => part.trim()).filter((part) => part !== "");
}

/** Undefined for an empty list and for one that starts with `others`. */
export function firstPersonName(names: string | undefined): string | undefined {
  const first = splitOutsideBraces(names ?? "", /\s+and\s+/iy)[0];
  return first === undefined || first.toLowerCase() === "others" ? undefined : first;
}

/** A name braced whole, as `{World Health Organization}`, is an organisation's, not a person's. */
export function isBracedWhole(name: string): boolean {
  return name.startsWith("{") && name.endsWith("}") && splitOutsideBraces(name, /\s+/y).length === 1;
}

function startsLowerCase(word: string): boolean {
  const firstLetter = /\p{L}/u.exec(word.replace(/^\{?\\[A-Za-z]+\s*|^\{?\\[^A-Za-z]/, ""))?.[0];
  return (
    firstLetter !== undefined &&
    firstLetter === firstLetter.toLowerCase() &&
    firstLetter !== firstLetter.toUpperCase()
  );
}

const GENERATION = /^(?:Jr|Sr|II|III|IV)\.?$/;

interface FamilyWords {
  /** The words the family name is in: all before a comma, else the whole name. */
  readonly words: readonly string[];
  readonly isBeforeComma: boolean;
}

/** `Martin Fowler Jr.` is a Fowler, though BibTeX itself, given no comma, calls that person Jr. */
function familyWords(name: string): FamilyWords {
  const commaParts = splitOutsideBraces(name, /,/y);
  const words = splitOutsideBraces(commaParts[0] ?? "", /\s+/y);
  const isBeforeComma = commaParts.length > 1 && !commaParts.slice(1).every((part) => GENERATION.test(part));
  const isGeneration = !isBeforeComma && words.length > 2 && GENERATION.test(words.at(-1) ?? "");
  return { words: isGeneration ? words.slice(0, -1) : words, isBeforeComma };
}

/**
 * BibTeX's "Last" part of a name: the words after the last lower-case particle, which is never
 * the final word. Without a particle it is, in `Last, First`, all the words before the comma,
 * and in `First Last` only the final word. So `van der Maaten, Laurens` and `Laurens van der
 * Maaten` both give `Maaten`, and `de los Angeles Garcia y Perez, Maria` gives `Perez`.
 */
export function lastNamePart(name: string): string {
  const { words, isBeforeComma } = familyWords(name);
  for (let index = words.length - 2; index >= 0; index -= 1) {
    if (startsLowerCase(words[index] ?? "")) return words.slice(index + 1).join(" ");
  }
  return (isBeforeComma ? words : words.slice(-1)).join(" ");
}

/** The first author's family name as a reader sees it, or an organisation's whole name. */
export function firstFamilyName(names: string | undefined): string | undefined {
  const name = firstPersonName(names);
  if (name === undefined) return undefined;
  const { words, isBeforeComma } = familyWords(name);
  const family = isBracedWhole(name) ? name : (isBeforeComma ? words : words.slice(-1)).join(" ");
  return latexToUnicode(family).replace(/\s+/g, " ").trim() || undefined;
}
