/** Small readers over LaTeX source, shared by the scanners that decide what TeX reads as code. */

export function endOfLine(source: string, from: number): number {
  const newline = source.indexOf("\n", from);
  return newline === -1 ? source.length : newline;
}

export function skipBlanksInLine(source: string, from: number): number {
  let index = from;
  while (source[index] === " " || source[index] === "\t") index += 1;
  return index;
}

/** The index after the group that opens at `openIndex`, or undefined when it does not close before `limit`. */
export function endOfGroup(
  source: string,
  openIndex: number,
  limit: number,
  onComment: (start: number, end: number) => void = () => {},
): number | undefined {
  const closing = source[openIndex] === "[" ? "]" : "}";
  const tokens = /\\[\s\S]|[%{}\]]/g;
  tokens.lastIndex = openIndex + 1;
  let braces = 0;
  for (let token = tokens.exec(source); token && token.index < limit; token = tokens.exec(source)) {
    const text = token[0];
    if (text === closing && braces === 0) return tokens.lastIndex;
    if (text === "{") braces += 1;
    else if (text === "}") braces -= 1;
    else if (text === "%") {
      tokens.lastIndex = Math.min(endOfLine(source, token.index), limit);
      onComment(token.index, tokens.lastIndex);
    }
  }
  return undefined;
}
