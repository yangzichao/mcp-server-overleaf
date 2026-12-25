export const LATEX_SECTION_LEVELS = [
  "part",
  "chapter",
  "section",
  "subsection",
  "subsubsection",
  "paragraph",
  "subparagraph",
] as const;

export type LatexSectionLevel = (typeof LATEX_SECTION_LEVELS)[number];

/** Reads a balanced `{...}` group starting at `openBraceIndex`, tolerating nested braces. */
function readBalancedGroup(
  text: string,
  openBraceIndex: number,
): { content: string; endIndex: number } | null {
  if (text[openBraceIndex] !== "{") return null;
  let depth = 0;
  for (let index = openBraceIndex; index < text.length; index += 1) {
    const character = text[index];
    if (character === "\\") {
      index += 1;
      continue;
    }
    if (character === "{") depth += 1;
    else if (character === "}") {
      depth -= 1;
      if (depth === 0) {
        return { content: text.slice(openBraceIndex + 1, index), endIndex: index };
      }
    }
  }
  return null;
}

/** Skips an optional `[...]` argument and the blanks after it, so `\section[short]{long}` gives the long title. */
function skipOptionalArgument(text: string, startIndex: number): number {
  if (text[startIndex] !== "[") return startIndex;
  let depth = 0;
  for (let index = startIndex; index < text.length; index += 1) {
    const character = text[index];
    if (character === "\\") {
      index += 1;
      continue;
    }
    if (character === "[") depth += 1;
    else if (character === "]") {
      depth -= 1;
      if (depth === 0) return index + 1 + (/^\s*/.exec(text.slice(index + 1))?.[0].length ?? 0);
    }
  }
  return startIndex;
}

export type SectionCommand =
  | {
      readonly kind: "heading";
      readonly index: number;
      readonly level: LatexSectionLevel;
      readonly title: string;
    }
  | { readonly kind: "trailing"; readonly index: number }
  | { readonly kind: "begin" | "end"; readonly index: number; readonly environment: string };

const LEVELS = LATEX_SECTION_LEVELS.join("|");
const HEADING = String.raw`\\(${LEVELS})\*?\s*[[{]`;
const TRAILING_MATTER = String.raw`\\(?:end\s*\{\s*document\s*\}|appendix\b|bibliography\s*\{|bibliographystyle\s*\{|printbibliography\b|begin\s*\{\s*thebibliography\s*\})`;
const ENVIRONMENT = String.raw`\\(begin|end)\s*\{([^{}]*)\}`;

/** What a title cannot hold. A brace nobody closed would otherwise make the rest of the file a title. */
const NOT_IN_A_TITLE = new RegExp(String.raw`\\(?:${LEVELS}|begin|end)(?![A-Za-z])`);
/** A title that is a macro's argument, as in \newcommand{\mysection}[1]{\section{#1}}. */
const MACRO_ARGUMENT = /(?:^|[^\\])#\d/;

function readTitle(maskedText: string, argumentStart: number): { title: string; end: number } | null {
  const group = readBalancedGroup(maskedText, skipOptionalArgument(maskedText, argumentStart));
  if (!group || NOT_IN_A_TITLE.test(group.content)) return null;
  return { title: group.content.replace(/\s+/g, " ").trim(), end: group.endIndex + 1 };
}

/** Undefined for a heading that is a macro's own definition, not a heading of the document. */
function readHeading(
  maskedText: string,
  index: number,
  level: LatexSectionLevel,
  argumentStart: number,
): { heading: SectionCommand | undefined; end: number } {
  const read = readTitle(maskedText, argumentStart);
  if (!read) return { heading: { kind: "heading", index, level, title: "" }, end: argumentStart + 1 };
  if (MACRO_ARGUMENT.test(read.title)) return { heading: undefined, end: read.end };
  return { heading: { kind: "heading", index, level, title: read.title }, end: read.end };
}

/** The headings of a file, and what can end a section, in the order they appear. */
export function* sectionCommands(maskedText: string): Generator<SectionCommand> {
  const commands = new RegExp(String.raw`\\\\|${HEADING}|${TRAILING_MATTER}|${ENVIRONMENT}`, "g");
  for (let match = commands.exec(maskedText); match; match = commands.exec(maskedText)) {
    const [written, level, side, environment] = match;
    const { index } = match;
    if (written === "\\\\") continue;
    if (level) {
      const read = readHeading(maskedText, index, level as LatexSectionLevel, commands.lastIndex - 1);
      commands.lastIndex = read.end;
      if (read.heading) yield read.heading;
    } else if (side) {
      yield { kind: side as "begin" | "end", index, environment: (environment ?? "").trim() };
    } else yield { kind: "trailing", index };
  }
}
