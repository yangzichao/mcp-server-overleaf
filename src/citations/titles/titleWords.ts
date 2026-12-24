import { foldLetters } from "../text/foldLetters.js";
import { latexToUnicode } from "../text/latexToUnicode.js";
import { plainRegistryText } from "../text/registryMarkup.js";

const GREEK_LETTER_NAMES: Record<string, string> = {
  α: "alpha",
  β: "beta",
  γ: "gamma",
  δ: "delta",
  ε: "epsilon",
  ζ: "zeta",
  η: "eta",
  θ: "theta",
  ι: "iota",
  κ: "kappa",
  λ: "lambda",
  μ: "mu",
  ν: "nu",
  ξ: "xi",
  π: "pi",
  ρ: "rho",
  σ: "sigma",
  τ: "tau",
  υ: "upsilon",
  φ: "phi",
  χ: "chi",
  ψ: "psi",
  ω: "omega",
};

/** A title from a .bib file or a registry without its LaTeX, JATS or HTML markup. */
export function readableTitle(title: string): string {
  return latexToUnicode(plainRegistryText(title));
}

function wordsOf(text: string): string[] {
  return text.split(/[^\p{L}\p{N}\p{M}]+/u).filter((word) => /[\p{L}\p{N}]/u.test(word));
}

/** The words to send to a search, spelled as a reader sees them. */
export function searchWords(title: string): string {
  return wordsOf(readableTitle(title).toLowerCase()).join(" ");
}

/**
 * The words two titles are compared by. Markup, accents, letter case and punctuation are noise;
 * `&` is "and", and a Greek letter on its own is its name, as registries write either.
 */
export function comparableWords(readable: string): string[] {
  return wordsOf(foldLetters(readable.replace(/&/g, " and "))).map(
    (word) => GREEK_LETTER_NAMES[word] ?? word,
  );
}

export function normalizeTitleWords(title: string): string[] {
  return comparableWords(readableTitle(title));
}
