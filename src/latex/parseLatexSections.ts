import { endWithinEnvironments, pairEnvironments } from "./sections/environmentSpans.js";
import {
  LATEX_SECTION_LEVELS,
  type LatexSectionLevel,
  type SectionCommand,
  sectionCommands,
} from "./sections/sectionCommands.js";
import { maskLatexSource } from "./source/prepareLatexSource.js";
import { scanSource } from "./source/scannedSource.js";

export { LATEX_SECTION_LEVELS };

export interface LatexSection {
  readonly level: LatexSectionLevel;
  readonly depth: number;
  readonly title: string;
  /** Inclusive, 1-based lines. Columns are zero-based; the end column is exclusive. */
  readonly startLine: number;
  readonly startColumn: number;
  readonly endLine: number;
  readonly endColumn: number | undefined;
}

/** For each command, the first later one that a section starting there cannot reach past. */
function nextBoundaries(commands: readonly SectionCommand[], endOfFile: number): number[] {
  const boundaries: number[] = new Array(commands.length).fill(endOfFile);
  const open: { position: number; depth: number }[] = [];
  for (const [position, command] of commands.entries()) {
    if (command.kind === "begin" || command.kind === "end") continue;
    const depth = command.kind === "heading" ? LATEX_SECTION_LEVELS.indexOf(command.level) : -1;
    while ((open.at(-1)?.depth ?? -1) >= Math.max(depth, 0)) {
      boundaries[open.pop()?.position ?? 0] = command.index;
    }
    if (command.kind === "heading") open.push({ position, depth });
  }
  return boundaries;
}

export function parseLatexSections(latexSource: string): LatexSection[] {
  const source = scanSource("", latexSource);
  const commands = [...sectionCommands(maskLatexSource(latexSource))];
  const environments = pairEnvironments(commands);
  const boundaries = nextBoundaries(commands, latexSource.length);

  /** A command that only blanks precede starts at column 0, so its indentation goes with it. */
  const positionOf = (index: number) => {
    const lineStart = latexSource.lastIndexOf("\n", index - 1) + 1;
    const isFirstOnItsLine = latexSource.slice(lineStart, index).trim() === "";
    return { line: source.lineAt(index), column: isFirstOnItsLine ? 0 : index - lineStart };
  };
  const endPositionOf = (index: number) => {
    if (index === latexSource.length) return { endLine: source.lineAt(index), endColumn: undefined };
    const { line, column } = positionOf(index);
    return column === 0 ? { endLine: line - 1, endColumn: undefined } : { endLine: line, endColumn: column };
  };

  return commands.flatMap((command, position) => {
    if (command.kind !== "heading") return [];
    const { line: startLine, column: startColumn } = positionOf(command.index);
    const boundary = boundaries[position] ?? latexSource.length;
    return {
      level: command.level,
      depth: LATEX_SECTION_LEVELS.indexOf(command.level),
      title: command.title,
      startLine,
      startColumn,
      ...endPositionOf(endWithinEnvironments(environments, command.index, boundary)),
    };
  });
}

export function extractSectionText(latexSource: string, section: LatexSection): string {
  const lines = latexSource.split("\n").slice(section.startLine - 1, section.endLine);
  const last = lines.length - 1;
  lines[last] = (lines[last] ?? "").slice(0, section.endColumn);
  lines[0] = (lines[0] ?? "").slice(section.startColumn);
  return lines.join("\n");
}

export function replaceSectionText(
  latexSource: string,
  section: LatexSection,
  replacementText: string,
): string {
  const lines = latexSource.split("\n");
  const first = section.startLine - 1;
  const prefix = (lines[first] ?? "").slice(0, section.startColumn);
  const suffix =
    section.endColumn === undefined ? "" : (lines[section.endLine - 1] ?? "").slice(section.endColumn);
  lines.splice(first, section.endLine - first, prefix + replacementText + suffix);
  return lines.join("\n");
}
