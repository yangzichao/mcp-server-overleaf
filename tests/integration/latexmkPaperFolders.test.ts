import { mkdtempSync, realpathSync, rmSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { gunzipSync } from "node:zlib";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { compileLatexProject } from "../../src/workflow/compileLatexProject.js";
import { shouldRunTexTests } from "../support/texAvailability.js";

/** Papers whose files are in folders have to compile here the way they do on Overleaf. */
let repositoryDirectory: string;
let buildDirectory: string;

beforeEach(() => {
  repositoryDirectory = realpathSync(mkdtempSync(join(tmpdir(), "overleaf-mcp-folders-")));
  buildDirectory = mkdtempSync(join(tmpdir(), "overleaf-mcp-folders-build-"));
});

afterEach(() => {
  rmSync(repositoryDirectory, { recursive: true, force: true });
  rmSync(buildDirectory, { recursive: true, force: true });
});

async function writeProject(files: Record<string, string>): Promise<void> {
  for (const [path, content] of Object.entries(files)) {
    await mkdir(join(repositoryDirectory, dirname(path)), { recursive: true });
    await writeFile(join(repositoryDirectory, path), content, "utf8");
  }
}

const documentWith = (preamble: string, body: string) =>
  `\\documentclass{article}\n${preamble}\n\\begin{document}\n${body}\n\\end{document}\n`;

const compile = (mainTexFile: string) =>
  compileLatexProject({ repositoryDirectory, buildDirectory, mainTexFile, timeoutMs: 120_000 });

describe.runIf(await shouldRunTexTests())("a paper whose files are in folders", () => {
  it("compiles chapters that \\include takes from a folder", async () => {
    await writeProject({
      "main.tex": documentWith("", "\\include{chapters/one/intro}"),
      "chapters/one/intro.tex": "Hello.\n",
    });

    expect(await compile("main.tex")).toMatchObject({ succeeded: true, errorLines: [] });
  });

  it("finds the files beside a main file that is itself in a folder", async () => {
    await writeProject({
      "paper/main.tex": documentWith("", "\\input{sections/body}\\include{sections/end}"),
      "paper/sections/body.tex": "Hello.\n",
      "paper/sections/end.tex": "Goodbye.\n",
    });

    expect(await compile("paper/main.tex")).toMatchObject({ succeeded: true, errorLines: [] });

    const syncTexMap = gunzipSync(await readFile(join(buildDirectory, "main.synctex.gz"))).toString("latin1");
    const sources = [...syncTexMap.matchAll(/^Input:\d+:(.*)$/gm)].map(([, path = ""]) =>
      path.replace("/./", "/"),
    );
    expect(sources).toContain(join(repositoryDirectory, "paper/main.tex"));
    expect(sources).toContain(join(repositoryDirectory, "paper/sections/body.tex"));
  });

  it("follows the latexmkrc at the top of the project when the main file is in a folder", async () => {
    await writeProject({
      latexmkrc: '$ENV{TEXINPUTS} = "../styles//:" . ($ENV{TEXINPUTS} // "");\n',
      "styles/house.sty": "\\ProvidesPackage{house}\n\\newcommand{\\greeting}{Hello.}\n",
      "paper/main.tex": documentWith("\\usepackage{house}", "\\greeting"),
    });

    expect(await compile("paper/main.tex")).toMatchObject({ succeeded: true, errorLines: [] });
  });
});
