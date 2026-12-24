/**
 * Text in the line ends of the file it goes into. A file whose every line ends in CRLF keeps them:
 * a client sends \n, which such a file never contains by itself, so a snippet of two lines was
 * never found and an insertion left the file with both kinds.
 */
export function withLineEndsOf(fileContent: string, text: string): string {
  const usesOnlyCrlf = fileContent.includes("\r\n") && !/(?:^|[^\r])\n/.test(fileContent);
  return usesOnlyCrlf ? text.replace(/\r?\n/g, "\r\n") : text;
}
