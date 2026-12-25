/** Text from a .bib field as a reader sees it: `Ko{\v{c}}isk{\'y}` is Kočiský and `$\beta$-VAE` is β-VAE. */

const COMBINING_ACCENTS: Record<string, string> = {
  "`": "\u0300",
  "'": "\u0301",
  "^": "\u0302",
  "~": "\u0303",
  "=": "\u0304",
  u: "\u0306",
  ".": "\u0307",
  '"': "\u0308",
  r: "\u030a",
  H: "\u030b",
  v: "\u030c",
  d: "\u0323",
  c: "\u0327",
  k: "\u0328",
  b: "\u0331",
};

/** Commands that stand for a character. */
const CHARACTER_COMMANDS: Record<string, string> = {
  ss: "ß",
  ae: "æ",
  AE: "Æ",
  oe: "œ",
  OE: "Œ",
  aa: "å",
  AA: "Å",
  o: "ø",
  O: "Ø",
  l: "ł",
  L: "Ł",
  i: "ı",
  j: "ȷ",
  dh: "ð",
  DH: "Ð",
  dj: "đ",
  DJ: "Đ",
  th: "þ",
  TH: "Þ",
  ng: "ŋ",
  NG: "Ŋ",
  alpha: "α",
  beta: "β",
  gamma: "γ",
  Gamma: "Γ",
  delta: "δ",
  Delta: "Δ",
  epsilon: "ε",
  varepsilon: "ε",
  zeta: "ζ",
  eta: "η",
  theta: "θ",
  vartheta: "θ",
  Theta: "Θ",
  iota: "ι",
  kappa: "κ",
  lambda: "λ",
  Lambda: "Λ",
  mu: "μ",
  nu: "ν",
  xi: "ξ",
  Xi: "Ξ",
  pi: "π",
  Pi: "Π",
  rho: "ρ",
  sigma: "σ",
  Sigma: "Σ",
  tau: "τ",
  upsilon: "υ",
  phi: "φ",
  varphi: "φ",
  Phi: "Φ",
  chi: "χ",
  psi: "ψ",
  Psi: "Ψ",
  omega: "ω",
  Omega: "Ω",
  ell: "ℓ",
  TeX: "TeX",
  LaTeX: "LaTeX",
  slash: "/",
  textendash: "–",
  textemdash: "—",
  textless: "<",
  textgreater: ">",
  textunderscore: "_",
};

const CHARACTER_COMMAND = new RegExp(
  String.raw`\\(${Object.keys(CHARACTER_COMMANDS).join("|")})(?![A-Za-z])(?:\{\}|\s+)?`,
  "g",
);
const ACCENTED_LETTER = /\\(?:([`'^~=."])|([uvHcdbkr])(?![A-Za-z]))\s*(?:\{\s*(\p{L})|(\p{L}))/gu;
const DOTLESS_LETTERS: Record<string, string> = { ı: "i", ȷ: "j" };

function withAccents(text: string): string {
  return text.replace(
    ACCENTED_LETTER,
    (written, symbol?: string, command?: string, braced?: string, bare?: string) => {
      const letter = braced ?? bare ?? "";
      const accented = `${DOTLESS_LETTERS[letter] ?? letter}${COMBINING_ACCENTS[symbol ?? command ?? ""] ?? ""}`;
      // The brace stays, so that it still pairs with the one after the letter.
      return braced === undefined ? accented : `${written.includes("{") ? "{" : ""}${accented}`;
    },
  );
}

export function latexToUnicode(text: string): string {
  const withoutLineBreaks = text.replace(/\\\\/g, " ");
  const withCharacters = withoutLineBreaks.replace(
    CHARACTER_COMMAND,
    (_, name: string) => CHARACTER_COMMANDS[name] ?? "",
  );
  return withAccents(withCharacters)
    .replace(/\\[A-Za-z]+\*?(?=\s*\{)/g, "")
    .replace(/\\[A-Za-z]+\*?/g, " ")
    .replace(/(?<!\\)[{}$]/g, "")
    .replace(/(?<!\\)~|\\[\s,;:!]/g, " ")
    .replace(/\\([&%$#_{}])/g, "$1")
    .replace(/\\[^A-Za-z]/g, "")
    .normalize("NFC");
}
