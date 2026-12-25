import { basename, dirname, join } from "node:path";

import { collectLatexDiagnostics } from "../latex/compileReport/collectLatexDiagnostics.js";
import { createOutputFolders } from "./createOutputFolders.js";
import { readFinalCompileLog } from "./readFinalCompileLog.js";
import { runTexProgram, TexProgramNotFoundError, type TexProgramRun } from "./texPrograms/runTexProgram.js";

export interface CompileResult {
  readonly succeeded: boolean;
  readonly mainTexFile: string;
  readonly errorLines: string[];
  readonly warningLines: string[];
  readonly tailOfLog: string;
}

/**
 * Compiles the project with latexmk into a build directory outside the clone, so
 * build artifacts never end up staged and pushed back to Overleaf.
 */
export async function compileLatexProject(options: {
  repositoryDirectory: string;
  buildDirectory: string;
  mainTexFile: string;
  timeoutMs: number;
}): Promise<CompileResult> {
  const { repositoryDirectory, buildDirectory, mainTexFile, timeoutMs } = options;
  await createOutputFolders(join(repositoryDirectory, dirname(mainTexFile)), buildDirectory);

  const latexmkArguments = [
    "-pdf",
    "-interaction=nonstopmode",
    "-file-line-error",
    "-halt-on-error",
    // The map from PDF positions to source lines, beside the PDF, for SyncTeX lookups.
    "-synctex=1",
    `-outdir=${buildDirectory}`,
    // As Overleaf does: TeX runs in the main file's folder, so a paper kept in a folder finds its
    // files, and latexmk still reads the project's own latexmkrc. It also drops the "./" below.
    ...(basename(mainTexFile).startsWith("-") ? [] : ["-cd"]),
    // "./" prefixed, always. latexmk parses any argument starting with a dash as an
    // option, so a file called "-weird.tex" is otherwise rejected as an unknown option
    // rather than compiled, and a name shaped like an option never reaches the parser.
    // The name comes from a model, so it is not ours to trust.
    `./${mainTexFile}`,
  ];

  const startedAtMs = Date.now();
  const run = await runLatexmk(latexmkArguments, repositoryDirectory, timeoutMs);
  const succeeded = run.exitCode === 0 && !run.timedOut;
  const combinedOutput = `${run.stdout}\n${run.stderr}`;
  const finalLog = await readFinalCompileLog({ buildDirectory, mainTexFile, startedAtMs, succeeded });

  if (succeeded) {
    const diagnostics = collectLatexDiagnostics(finalLog ?? combinedOutput);
    return {
      succeeded,
      mainTexFile,
      errorLines: diagnostics.errorLines,
      warningLines: diagnostics.warningLines,
      tailOfLog: combinedOutput.split("\n").slice(-30).join("\n"),
    };
  }

  const logDiagnostics = collectLatexDiagnostics(finalLog ?? "");
  // latexmk can stop before any LaTeX pass runs, and then only its own output says why.
  const diagnostics =
    logDiagnostics.errorLines.length > 0 ? logDiagnostics : collectLatexDiagnostics(combinedOutput);
  if (run.timedOut) {
    diagnostics.errorLines.unshift(`Compilation timed out after ${timeoutMs} ms.`);
  } else if (diagnostics.errorLines.length === 0) {
    diagnostics.errorLines.push(`latexmk failed (${run.exitCode ?? "stopped by a signal"}).`);
  }
  return {
    succeeded,
    mainTexFile,
    errorLines: diagnostics.errorLines,
    warningLines: diagnostics.warningLines,
    tailOfLog: combinedOutput.split("\n").slice(-40).join("\n"),
  };
}

async function runLatexmk(
  latexmkArguments: readonly string[],
  workingDirectory: string,
  timeoutMs: number,
): Promise<TexProgramRun> {
  try {
    return await runTexProgram({
      program: "latexmk",
      programArguments: latexmkArguments,
      workingDirectory,
      timeoutMs,
    });
  } catch (error) {
    if (!(error instanceof TexProgramNotFoundError)) throw error;
    throw new Error(
      "latexmk was not found on PATH. Install a TeX distribution (MacTeX/TeX Live), or compile on Overleaf's servers with compile_project (where overleaf), which needs OVERLEAF_SESSION_COOKIE and compiles only what has been pushed.",
    );
  }
}
