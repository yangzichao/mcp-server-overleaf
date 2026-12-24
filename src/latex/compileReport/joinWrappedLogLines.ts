/** TeX breaks a line of its log after this many characters, in the middle of a word or a file name. */
const LONGEST_LOG_LINE = 79;

/** What starts a line of its own, so it is never the rest of the line before. */
const STARTS_A_MESSAGE =
  /^(?:! |\.\/|LaTeX |Package |Class |Overfull |Underfull |Missing character|Warning--|$)/;

/** pdfTeX counts bytes, XeTeX and LuaTeX characters. */
function mayBeBrokenOff(line: string): boolean {
  return line.length === LONGEST_LOG_LINE || Buffer.byteLength(line) === LONGEST_LOG_LINE;
}

/** The log's lines as TeX wrote them before it broke the long ones. */
export function joinWrappedLogLines(log: string): string[] {
  const joined: string[] = [];
  let isBrokenOff = false;
  for (const written of log.split("\n")) {
    const line = written.replace(/\r$/, "");
    if (isBrokenOff && !STARTS_A_MESSAGE.test(line)) joined.push(`${joined.pop() ?? ""}${line}`);
    else joined.push(line);
    isBrokenOff = mayBeBrokenOff(line);
  }
  return joined;
}
