import { readLiteralArgument } from "./literalArguments.js";
import { conditionalTestFor, findEndOfDroppedText } from "./texConditionals.js";
import { endOfLine } from "./texTokens.js";
import { readVerbatimEnvironment } from "./verbatimEnvironments.js";

export interface IgnoredRange {
  readonly start: number;
  readonly end: number;
}

const END_OF_DOCUMENT = /\s*\{document\}/y;

/**
 * The parts of a file TeX does not read as code, in order: comments, printed text, what \iffalse
 * drops, and everything after \end{document} or \endinput. An abandoned draft kept in one of those
 * places defines no label, cites nothing and has no sections.
 */
export function findIgnoredRanges(source: string): IgnoredRange[] {
  return new IgnoredTextScanner(source).scan();
}

class IgnoredTextScanner {
  private readonly ranges: IgnoredRange[] = [];
  private readonly tokens = /[%{}]|\\(?:([A-Za-z@]+)|[\s\S])/g;
  private readonly isConditional;
  private openGroups = 0;
  private openConditionals = 0;
  private looksForDroppedText = true;

  constructor(private readonly source: string) {
    this.isConditional = conditionalTestFor(source);
  }

  scan(): IgnoredRange[] {
    for (let token = this.tokens.exec(this.source); token; token = this.tokens.exec(this.source)) {
      if (token[0] === "%") this.ignore(token.index, endOfLine(this.source, token.index));
      else if (token[0] === "{") this.openGroups += 1;
      else if (token[0] === "}") this.openGroups = Math.max(0, this.openGroups - 1);
      else if (token[1]) this.readCommand(token[1], token.index, this.tokens.lastIndex);
    }
    return this.ranges;
  }

  private ignore(start: number, end: number): void {
    if (end > start) this.ranges.push({ start, end });
    this.tokens.lastIndex = Math.max(end, this.tokens.lastIndex);
  }

  /** False inside a macro definition or a conditional, where the command may never run. */
  private get isSureToRun(): boolean {
    return this.openGroups === 0 && this.openConditionals === 0;
  }

  private readCommand(command: string, start: number, end: number): void {
    switch (command) {
      case "begin":
        this.readEnvironment(end);
        return;
      case "end":
        this.readEndOfDocument(end);
        return;
      case "endinput":
        this.readEndOfInput(start, end);
        return;
      case "iffalse":
        this.readDroppedText(end);
        return;
      case "newif":
        this.tokens.lastIndex = this.endOfNextCommand(end);
        return;
      case "fi":
        this.openConditionals = Math.max(0, this.openConditionals - 1);
        return;
      default:
        if (this.isConditional(command, this.source[end])) this.openConditionals += 1;
        else this.readLiteral(command, end);
    }
  }

  private readEnvironment(end: number): void {
    const environment = readVerbatimEnvironment(this.source, end, (from, to) => this.ignore(from, to));
    if (!environment) return;
    this.ignore(environment.bodyStart, environment.bodyEnd);
    this.tokens.lastIndex = environment.end;
  }

  private readLiteral(command: string, end: number): void {
    const literal = readLiteralArgument(this.source, command, end);
    if (!literal) return;
    if (!literal.isCode) this.ignore(literal.start + 1, literal.end - 1);
    this.tokens.lastIndex = literal.end;
  }

  private readEndOfDocument(end: number): void {
    END_OF_DOCUMENT.lastIndex = end;
    const name = END_OF_DOCUMENT.exec(this.source);
    if (name && this.isSureToRun) this.ignore(end + name[0].length, this.source.length);
  }

  private readEndOfInput(start: number, end: number): void {
    const lineStart = this.source.lastIndexOf("\n", start) + 1;
    if (this.isSureToRun && this.source.slice(lineStart, start).trim() === "") this.ignoreAfterLine(end);
  }

  /** TeX still reads the rest of the line that has \endinput. */
  private ignoreAfterLine(end: number): void {
    const lineEnd = endOfLine(this.source, end);
    const comment = /(?<!\\)%/.exec(this.source.slice(end, lineEnd));
    if (comment) this.ignore(end + comment.index, lineEnd);
    this.ignore(lineEnd, this.source.length);
  }

  private readDroppedText(end: number): void {
    const droppedEnd = this.looksForDroppedText
      ? findEndOfDroppedText(this.source, end, this.isConditional)
      : undefined;
    // One \iffalse without a \fi means the pairs in this file cannot be told, so none is searched again.
    if (droppedEnd === undefined) this.looksForDroppedText = false;
    else this.ignore(end, droppedEnd);
    // The \fi that ends the text, or the one that ends the part behind \else, is still to come.
    this.openConditionals += 1;
  }

  private endOfNextCommand(from: number): number {
    const next = /\s*\\[A-Za-z@]+/y;
    next.lastIndex = from;
    return next.exec(this.source) ? next.lastIndex : from;
  }
}
