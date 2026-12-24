import { describe, expect, it } from "vitest";

import { maskLatexSource, prepareLatexSource } from "../../../src/latex/source/prepareLatexSource.js";

const LIVE = "\\label{live}";
const DEAD = "\\label{dead}";

describe("text TeX does not read as code", () => {
  it.each([
    ["a one-line verbatim", `\\begin{verbatim}${DEAD}\\end{verbatim}${LIVE}`],
    ["\\verb with a percent sign", `\\verb|%${DEAD}| ${LIVE}`],
    ["\\lstinline and \\mintinline", `\\lstinline{%${DEAD}} \\mintinline{c}|%${DEAD}| ${LIVE}`],
    ["a percent sign in a link", `\\url{https://ex.org/my%20data} \\href{https://ex.org/a%b}{x} ${LIVE}`],
    ["\\iffalse", `\\iffalse\n${DEAD}\n\\fi\n${LIVE}`],
    ["\\iffalse with a conditional inside", `\\iffalse\n\\ifdim 1pt<2pt ${DEAD}\\fi ${DEAD}\n\\fi ${LIVE}`],
    ["\\iffalse with an \\else", `\\iffalse ${DEAD}\\else ${LIVE}\\fi`],
    ["what follows \\end{document}", `${LIVE}\n\\end{document}\n${DEAD}`],
    ["what follows \\endinput", `${LIVE}\n\\endinput\n${DEAD}`],
    ["filecontents", `\\begin{filecontents}{a.tex}\n${DEAD}\n\\end{filecontents}\n${LIVE}`],
  ])("leaves out %s and reads on after it", (_, source) => {
    expect(prepareLatexSource(source).match(/\\label\{\w+\}/g)).toEqual([LIVE]);
    expect(maskLatexSource(source)).toHaveLength(source.length);
    expect(maskLatexSource(source).indexOf(LIVE)).toBe(source.indexOf(LIVE));
  });

  it.each([
    ["\\endinput inside a macro definition", `\\newcommand{\\stop}{\\endinput}\n${LIVE}`],
    ["\\end{document} in a verbatim", `\\begin{verbatim}\n\\end{document}\n\\end{verbatim}\n${LIVE}`],
    ["a commented-out \\iffalse", `% \\iffalse\n${LIVE}`],
    ["an \\iffalse that is never closed", `\\iffalse\n${LIVE}`],
    ["the switch \\newif makes", `\\newif\\ifdraft\n\\ifdraft ${LIVE}\\fi`],
  ])("does not stop at %s", (_, source) => {
    expect(prepareLatexSource(source)).toContain(LIVE);
  });
});
