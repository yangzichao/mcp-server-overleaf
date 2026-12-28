import type { BibliographyCursor } from "./bibliographyCursor.js";
import type { BibliographyMacros } from "./bibliographyMacros.js";

/** One entry as written, without the place it was found at. */
export interface BibliographyEntryRead {
  readonly entryTypeInLowerCase: string;
  readonly key: string;
  /** Each field read before the entry's closer, or before the error that stopped it. */
  readonly fields: ReadonlyMap<string, string>;
  readonly cutShortByAnError: boolean;
}

/** An entry or command whose opening brace or parenthesis has been read. */
interface OpenedCommand {
  readonly cursor: BibliographyCursor;
  readonly macros: BibliographyMacros;
  readonly opener: "{" | "(";
  /** Either closer ends what biber reads, with a warning when it does not match the opener. */
  readonly closers: readonly string[];
}

/**
 * Reads what follows an `@`: an entry, or a command that defines no key. The cursor holds the
 * rejection when the program reports an error in it.
 */
export function readBibliographyCommand(
  cursor: BibliographyCursor,
  macros: BibliographyMacros,
): BibliographyEntryRead | undefined {
  cursor.skipIgnored();
  const name = cursor.readName().toLowerCase();
  if (name === "") cursor.reject("an entry type");
  // @comment comments out only its own name for BibTeX, which reads on right after it.
  if (name === "comment" && cursor.grammar === "BibTeX") {
    if (/["#%'),=}]/.test(cursor.peek())) cursor.reject('"{"');
    return undefined;
  }
  if (name === "") return undefined;

  cursor.skipIgnored();
  const opener = cursor.peek();
  if (opener !== "{" && opener !== "(") {
    cursor.reject('"{"');
    return undefined;
  }
  const matchingCloser = opener === "{" ? "}" : ")";
  if (name === "comment") {
    if (!cursor.skipBalanced(opener, matchingCloser)) cursor.reject("the end of the @comment");
    return undefined;
  }

  cursor.position += 1;
  cursor.skipIgnored();
  const closers = cursor.grammar === "biber" ? ["}", ")"] : [matchingCloser];
  return readBody(name, { cursor, macros, opener, closers });
}

function readBody(name: string, command: OpenedCommand): BibliographyEntryRead | undefined {
  if (name === "string") {
    readMacroDefinition(command);
    return undefined;
  }
  if (name === "preamble") {
    const value = command.cursor.readValue((macroName) => command.macros.expand(macroName));
    if (value !== null) requireCloser(command);
    return undefined;
  }
  const key = command.cursor.readKey(command.opener);
  const fields = new Map<string, string>();
  const endsAtItsCloser = acceptsKey(key, command) && readFieldsInto(fields, command);
  return key === ""
    ? undefined
    : { entryTypeInLowerCase: name, key, fields, cutShortByAnError: !endsAtItsCloser };
}

function skipCloser({ cursor, closers }: OpenedCommand): boolean {
  cursor.skipIgnored();
  if (!closers.includes(cursor.peek())) return false;
  cursor.position += 1;
  return true;
}

function requireCloser(command: OpenedCommand): void {
  if (!skipCloser(command)) command.cursor.reject(`"${command.closers[0]}"`);
}

/** BibTeX takes an empty key, and a key with no comma after it when the entry ends there. */
function acceptsKey(key: string, { cursor }: OpenedCommand): boolean {
  if (cursor.grammar === "BibTeX") return true;
  cursor.skipIgnored();
  if (key !== "" && cursor.peek() === ",") return true;
  cursor.reject(key === "" ? "a citation key" : '","');
  return false;
}

/**
 * False when an error stops the entry before its closer. Of a repeated field BibTeX keeps the first
 * value and biber the last.
 */
function readFieldsInto(fields: Map<string, string>, command: OpenedCommand): boolean {
  const { cursor, macros } = command;
  while (!skipCloser(command)) {
    if (cursor.peek() !== ",") {
      cursor.reject(`"," or "${command.closers[0]}"`);
      return false;
    }
    cursor.position += 1;
    if (skipCloser(command)) return true;
    const name = cursor.readName().toLowerCase();
    if (name === "") cursor.reject("a field name");
    if (name === "" || !skipEqualsSign(cursor)) return false;
    const value = cursor.readValue((macroName) => macros.expand(macroName));
    if (value === null) return false;
    if (cursor.grammar === "biber" || !fields.has(name)) fields.set(name, value.trim());
  }
  return true;
}

function skipEqualsSign(cursor: BibliographyCursor): boolean {
  cursor.skipIgnored();
  if (cursor.peek() !== "=") {
    cursor.reject('"="');
    return false;
  }
  cursor.position += 1;
  return true;
}

/**
 * BibTeX defines the name as its own lower-cased name as soon as it reads it, so that is what a
 * definition an error cuts short leaves behind. biber allows an empty @string, and a comma before
 * the closer.
 */
function readMacroDefinition(command: OpenedCommand): void {
  const { cursor, macros } = command;
  if (cursor.grammar === "biber" && skipCloser(command)) return;
  const name = cursor.readName();
  if (name === "") {
    cursor.reject("an @string name");
    return;
  }
  macros.define(name, name.toLowerCase());
  if (!skipEqualsSign(cursor)) return;
  const value = cursor.readValue((macroName) => macros.expand(macroName, name));
  if (value === null) return;
  macros.define(name, value);
  if (cursor.grammar === "biber" && cursor.peek() === ",") cursor.position += 1;
  requireCloser(command);
}
