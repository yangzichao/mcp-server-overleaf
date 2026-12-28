import type { BibliographyGrammar } from "./bibliographyReadingRules.js";

const NOT_IN_A_NAME = new Set(['"', "#", "%", "'", "(", ")", ",", "=", "{", "}"]);

function isWhitespace(character: string): boolean {
  return /\s/.test(character);
}

function isDigit(character: string): boolean {
  return character >= "0" && character <= "9";
}

function isBibtexNameCharacter(character: string): boolean {
  const code = character.charCodeAt(0);
  return code > 31 && code !== 127 && !NOT_IN_A_NAME.has(character) && !isWhitespace(character);
}

function isBiberNameCharacter(character: string): boolean {
  return character !== "\\" && isBibtexNameCharacter(character);
}

/** The first character the program does not accept, and what it needed there. */
export interface RejectedText {
  readonly position: number;
  readonly expected: string;
}

/**
 * A read that returns null has rejected the text, and leaves the position at the first character
 * the program rejects, which is where BibTeX goes on looking for the next `@`.
 */
export class BibliographyCursor {
  private firstRejection: RejectedText | undefined;
  private readonly isNameCharacter: (character: string) => boolean;

  constructor(
    readonly text: string,
    public position: number,
    readonly grammar: BibliographyGrammar,
  ) {
    this.isNameCharacter = grammar === "biber" ? isBiberNameCharacter : isBibtexNameCharacter;
  }

  get rejected(): RejectedText | undefined {
    return this.firstRejection;
  }

  reject(expected: string): null {
    this.firstRejection ??= { position: this.position, expected };
    return null;
  }

  peek(): string {
    return this.text[this.position] ?? "";
  }

  /**
   * White space, and for biber also a comment from `%` to the end of its line. biber drops an
   * apostrophe or a backslash outside a value together with the character after it.
   */
  skipIgnored(): void {
    for (;;) {
      const character = this.peek();
      if (isWhitespace(character)) this.position += 1;
      else if (this.grammar === "biber" && character === "%") this.skipLine();
      else if (this.grammar === "biber" && (character === "'" || character === "\\")) {
        this.position = Math.min(this.position + 2, this.text.length);
      } else return;
    }
  }

  /** Moves to the next `@` outside an entry. To biber a `%` that starts a word starts a comment. */
  skipToNextAt(): boolean {
    if (this.grammar === "biber") {
      this.skipBiberTextBetweenEntries();
    } else {
      const at = this.text.indexOf("@", this.position);
      this.position = at === -1 ? this.text.length : at;
    }
    return this.peek() === "@";
  }

  /** An entry type, field name or macro name, none of which either program lets start with a digit. */
  readName(): string {
    return isDigit(this.peek()) ? "" : this.readWhile(this.isNameCharacter);
  }

  /**
   * An entry key. BibTeX takes everything up to a comma or white space, or up to a `}` when that
   * closes the entry, so a `)` belongs to the key of an entry opened with `(`. biber takes the
   * characters of a name.
   */
  readKey(opener: string): string {
    if (this.grammar === "biber") return this.readWhile(this.isNameCharacter);
    return this.readWhile(
      (character) => character !== "," && !(opener === "{" && character === "}") && !isWhitespace(character),
    );
  }

  readValue(expandMacro: (name: string) => string): string | null {
    const parts: string[] = [];
    for (;;) {
      this.skipIgnored();
      const part = this.readValuePart(expandMacro);
      if (part === null) return null;
      parts.push(part);
      this.skipIgnored();
      if (this.peek() !== "#") return parts.join("");
      this.position += 1;
    }
  }

  /** What biber takes for the body of a @comment: up to the closer that matches its opener. */
  skipBalanced(opener: string, closer: string): boolean {
    let depth = 0;
    for (; this.position < this.text.length; this.position += 1) {
      const character = this.peek();
      if (character === opener) depth += 1;
      else if (character === closer) depth -= 1;
      if (depth === 0) {
        this.position += 1;
        return true;
      }
    }
    return false;
  }

  private readValuePart(expandMacro: (name: string) => string): string | null {
    const character = this.peek();
    if (character === "{" || character === '"') return this.readDelimited();
    if (isDigit(character)) {
      const digits = this.readWhile(isDigit);
      const namesABiberMacro = this.grammar === "biber" && this.isNameCharacter(this.peek());
      return namesABiberMacro ? expandMacro(digits + this.readWhile(this.isNameCharacter)) : digits;
    }
    const macroName = this.readName();
    return macroName === "" ? this.reject("a value in braces or quotes") : expandMacro(macroName);
  }

  /**
   * Every brace counts, since a backslash escapes nothing, and a quoted value ends at a `"` outside
   * braces. A `}` that closes no brace ends a braced value and is an error in a quoted one.
   */
  private readDelimited(): string | null {
    const closer = this.peek() === '"' ? '"' : "}";
    const start = this.position + 1;
    let end = start;
    for (let depth = 0; end < this.text.length; end += 1) {
      const character = this.text[end];
      if (depth === 0 && (character === closer || character === "}")) break;
      if (character === "{") depth += 1;
      else if (character === "}") depth -= 1;
    }
    this.position = end;
    if (this.peek() !== closer) return this.reject(`the closing ${closer} of a value`);
    this.position += 1;
    return this.text.slice(start, end);
  }

  private skipBiberTextBetweenEntries(): void {
    while (this.position < this.text.length && this.peek() !== "@") {
      if (this.peek() === "%") this.skipLine();
      else if (isWhitespace(this.peek())) this.position += 1;
      else this.readWhile((character) => character !== "@" && !isWhitespace(character));
    }
  }

  private skipLine(): void {
    const lineEnd = this.text.indexOf("\n", this.position);
    this.position = lineEnd === -1 ? this.text.length : lineEnd + 1;
  }

  private readWhile(accepts: (character: string) => boolean): string {
    const start = this.position;
    while (this.position < this.text.length && accepts(this.peek())) this.position += 1;
    return this.text.slice(start, this.position);
  }
}
