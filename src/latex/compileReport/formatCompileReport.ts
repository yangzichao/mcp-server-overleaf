import type { CompileResult } from "../../workflow/compileLatexProject.js";
import { describeDiagnostics } from "./describeDiagnostics.js";

/**
 * Turns a latexmk run into something a model can act on: the verdict first, then the
 * errors, then the tail of the log only when the compile actually failed.
 */
export function formatCompileReport(result: CompileResult): string {
  return [
    `${result.succeeded ? "Compiled" : "FAILED to compile"} ${result.mainTexFile}.`,
    ...describeDiagnostics(result),
    ...(result.succeeded ? [] : ["", "end of log:", result.tailOfLog]),
  ].join("\n");
}
