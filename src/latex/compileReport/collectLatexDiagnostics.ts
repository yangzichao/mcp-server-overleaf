import { joinWrappedLogLines } from "./joinWrappedLogLines.js";

/**
 * Picks the lines worth reporting out of a LaTeX run's output: errors, and the warnings a
 * reader would act on. Used for latexmk's output locally and for the `output.log` Overleaf's
 * compiler leaves, which follow the same conventions.
 */

export interface LatexDiagnostics {
  /** In the order of the log. */
  readonly errorLines: string[];
  /** What the reader of the PDF would miss first, a box a little too wide last. */
  readonly warningLines: string[];
}

/**
 * BibTeX's and biber's own messages, which latexmk passes through and Overleaf keeps in
 * output.blg. A missing .bib file or a malformed entry shows up only here: LaTeX itself
 * just reports every citation as undefined.
 */
const BIBLIOGRAPHY_ERROR_PATTERNS = [
  /^I couldn't open (?:database|style|file name) file/,
  /^I found no \\(?:citation|bibdata|bibstyle) command/,
  /---line \d+ of file /,
  /^(?:\[\d+\] [\w.:]+> )?ERROR - /,
];
/** `-file-line-error` renders errors as `file.tex:12: Undefined control sequence`; a link's port is no line. */
const ERROR_WITH_ITS_LINE = /^(?:(?!:\/\/).)+\.\w+:\d+:/;

const TEX_WARNING = /^(?:LaTeX|Package|Class)\s.*Warning/;
/** Text that is missing or wrong in the PDF, such as `??` for a reference. */
const WRONG_REFERENCE = /undefined|multiply defined/;
const MISSING_ENTRY_PATTERNS = [
  /^Warning--I didn't find a database entry/,
  /^(?:\[\d+\] [\w.:]+> )?WARN - I didn't find a database entry/,
];
const MISSING_CHARACTER = /^Missing character: There is no /;
const OTHER_WARNING_PATTERNS = [TEX_WARNING, /^Warning--/, /^(?:\[\d+\] [\w.:]+> )?WARN - /];
const BOX_WARNING = /^(?:Overfull|Underfull)/;
/** `Font shape ... undefined` names a substitute font, and no text is lost. */
const FONT_WARNING = /^LaTeX Font Warning/;

function isLatexError(line: string): boolean {
  return (
    ERROR_WITH_ITS_LINE.test(line) ||
    line.startsWith("! ") ||
    BIBLIOGRAPHY_ERROR_PATTERNS.some((pattern) => pattern.test(line))
  );
}

/** 0 comes first; undefined for a line that is no warning. */
function warningRank(line: string): number | undefined {
  if (FONT_WARNING.test(line)) return 2;
  if (TEX_WARNING.test(line) && WRONG_REFERENCE.test(line)) return 0;
  if (MISSING_ENTRY_PATTERNS.some((pattern) => pattern.test(line))) return 0;
  if (MISSING_CHARACTER.test(line)) return 1;
  if (OTHER_WARNING_PATTERNS.some((pattern) => pattern.test(line))) return 2;
  return BOX_WARNING.test(line) ? 3 : undefined;
}

export function collectLatexDiagnostics(compilerOutput: string): LatexDiagnostics {
  const errorLines: string[] = [];
  const warningsByRank: string[][] = [[], [], [], []];
  for (const line of joinWrappedLogLines(compilerOutput)) {
    if (isLatexError(line)) {
      errorLines.push(line.trim());
      continue;
    }
    const rank = warningRank(line);
    if (rank !== undefined) warningsByRank[rank]?.push(line.trim());
  }
  return { errorLines, warningLines: [...new Set(warningsByRank.flat())] };
}
