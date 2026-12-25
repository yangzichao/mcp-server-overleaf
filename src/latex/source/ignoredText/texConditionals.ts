import { endOfLine } from "./texTokens.js";

/** Conditionals whose test can start with a brace or bracket, or that are too common to guess about. */
const TEX_CONDITIONALS: ReadonlySet<string> = new Set([
  "if",
  "ifcat",
  "ifcase",
  "ifcsname",
  "ifdefined",
  "ifdim",
  "ifeof",
  "iffalse",
  "ifhmode",
  "ifinner",
  "ifmmode",
  "ifnum",
  "ifodd",
  "iftrue",
  "ifvmode",
  "ifx",
]);
/** Commands that start with "if" and end without a \fi: the arrow ⇔, and etoolbox's tests of a macro. */
const NOT_CONDITIONALS = /^(?:iff|ifundef|ifdef(?!ined$)[a-z]*)$/;
const NEW_CONDITIONAL = /\\newif\s*\\(if[A-Za-z@]+)/g;

export type ConditionalTest = (command: string, nextCharacter: string | undefined) => boolean;

/**
 * Tells \ifdraft, which needs a \fi, from \ifthenelse{…}{…}{…}, which does not. A name the source
 * does not declare with \newif counts as a conditional unless an argument follows it.
 */
export function conditionalTestFor(source: string): ConditionalTest {
  const declared = new Set([...source.matchAll(NEW_CONDITIONAL)].map((match) => match[1] ?? ""));
  return (command, nextCharacter) => {
    if (!command.startsWith("if")) return false;
    if (declared.has(command) || TEX_CONDITIONALS.has(command)) return true;
    return !NOT_CONDITIONALS.test(command) && nextCharacter !== "{" && nextCharacter !== "[";
  };
}

/**
 * Where the text that \iffalse drops ends: at its \fi, or at an \else, behind which TeX reads on.
 * Undefined when neither follows. Comments are still comments in dropped text.
 */
export function findEndOfDroppedText(
  source: string,
  afterIffalse: number,
  isConditional: ConditionalTest,
): number | undefined {
  const tokens = /%|\\(?:([A-Za-z@]+)|[\s\S])/g;
  tokens.lastIndex = afterIffalse;
  let nested = 0;
  for (let token = tokens.exec(source); token; token = tokens.exec(source)) {
    const command = token[1] ?? "";
    if (token[0] === "%") tokens.lastIndex = endOfLine(source, token.index);
    else if (command === "fi") {
      if (nested === 0) return token.index;
      nested -= 1;
    } else if (command === "else" && nested === 0) return token.index;
    else if (isConditional(command, source[tokens.lastIndex])) nested += 1;
  }
  return undefined;
}
