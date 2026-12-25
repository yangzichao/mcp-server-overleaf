import { endOfGroup, endOfLine, skipBlanksInLine } from "./texTokens.js";

/** Commands that print the text between two equal characters as it stands: \verb|%|. */
const VERBATIM_COMMANDS: ReadonlySet<string> = new Set(["verb", "Verb", "lstinline", "mintinline"]);
/** Commands whose first argument is an address, where a percent sign is only a percent sign. */
const ADDRESS_COMMANDS: ReadonlySet<string> = new Set(["url", "nolinkurl", "href", "path"]);

export interface LiteralArgument {
  /** Where the literal text starts and ends, its delimiters included. */
  readonly start: number;
  readonly end: number;
  /** An address stays readable; text printed by \verb is not code. */
  readonly isCode: boolean;
}

function endOfBracedLiteral(source: string, openIndex: number, limit: number): number | undefined {
  let braces = 0;
  for (let index = openIndex; index < limit; index += 1) {
    if (source[index] === "{") braces += 1;
    else if (source[index] === "}") {
      braces -= 1;
      if (braces === 0) return index + 1;
    }
  }
  return undefined;
}

/** Skips `[options]` and, for \mintinline, the language, on the way to the literal text. */
function startOfLiteral(source: string, command: string, afterCommand: number, limit: number): number {
  if (command === "verb" || command === "Verb")
    return source[afterCommand] === "*" ? afterCommand + 1 : afterCommand;
  let start = skipBlanksInLine(source, afterCommand);
  if (source[start] === "[") start = endOfGroup(source, start, limit) ?? start;
  if (command === "mintinline" && source[start] === "{") start = endOfGroup(source, start, limit) ?? start;
  return start;
}

/** The argument TeX takes character by character, when the command ending at `afterCommand` has one on its line. */
export function readLiteralArgument(
  source: string,
  command: string,
  afterCommand: number,
): LiteralArgument | undefined {
  const isAddress = ADDRESS_COMMANDS.has(command);
  if (!isAddress && !VERBATIM_COMMANDS.has(command)) return undefined;
  const limit = endOfLine(source, afterCommand);
  const start = startOfLiteral(source, command, afterCommand, limit);
  const delimiter = source[start] ?? "";
  if (delimiter === "{" && command !== "verb" && command !== "Verb") {
    const end = endOfBracedLiteral(source, start, limit);
    return end === undefined ? undefined : { start, end, isCode: isAddress };
  }
  if (isAddress || start >= limit || /[\sA-Za-z*}]/.test(delimiter)) return undefined;
  const closing = source.indexOf(delimiter, start + 1);
  return closing === -1 || closing >= limit ? undefined : { start, end: closing + 1, isCode: false };
}
