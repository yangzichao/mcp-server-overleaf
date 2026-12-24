import { endOfGroup, skipBlanksInLine } from "./texTokens.js";

/**
 * Environments whose body is printed, dropped or written to a file as it stands. A `\ref` inside
 * a code listing is text, and a `\label` inside a `comment` environment defines nothing.
 */

type ArgumentShape = "none" | "options" | "options-and-name";

const ARGUMENTS_BY_ENVIRONMENT: ReadonlyMap<string, ArgumentShape> = new Map([
  ["verbatim", "none"],
  ["verbatim*", "none"],
  ["comment", "none"],
  ["Verbatim", "options"],
  ["Verbatim*", "options"],
  ["BVerbatim", "options"],
  ["LVerbatim", "options"],
  ["lstlisting", "options"],
  ["minted", "options-and-name"],
  ["filecontents", "options-and-name"],
  ["filecontents*", "options-and-name"],
]);

const ENVIRONMENT_NAME = /\s*\{([^{}]*)\}/y;

export interface VerbatimEnvironment {
  readonly bodyStart: number;
  readonly bodyEnd: number;
  readonly end: number;
}

/**
 * The verbatim-like environment whose `\begin` ends at `afterBegin`, if it is one. Its options are
 * code: that is where lstlisting and minted take a label= a `\ref` elsewhere may point at.
 */
export function readVerbatimEnvironment(
  source: string,
  afterBegin: number,
  onComment: (start: number, end: number) => void,
): VerbatimEnvironment | undefined {
  ENVIRONMENT_NAME.lastIndex = afterBegin;
  const name = ENVIRONMENT_NAME.exec(source);
  const environment = name?.[1] ?? "";
  const shape = ARGUMENTS_BY_ENVIRONMENT.get(environment);
  if (!name || !shape) return undefined;

  const afterName = afterBegin + name[0].length;
  const endPattern = new RegExp(`\\\\end\\s*\\{${environment.replaceAll("*", "\\*")}\\}`, "g");
  endPattern.lastIndex = afterName;
  const endCommand = endPattern.exec(source);
  const bodyEnd = endCommand?.index ?? source.length;

  let bodyStart = afterName;
  const readArgument = (opening: string): void => {
    const argumentStart = skipBlanksInLine(source, bodyStart);
    if (source[argumentStart] !== opening) return;
    bodyStart = endOfGroup(source, argumentStart, bodyEnd, onComment) ?? bodyStart;
  };
  if (shape !== "none") readArgument("[");
  if (shape === "options-and-name") readArgument("{");
  return { bodyStart, bodyEnd, end: endCommand ? bodyEnd + endCommand[0].length : source.length };
}
