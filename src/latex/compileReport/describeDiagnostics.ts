import type { LatexDiagnostics } from "./collectLatexDiagnostics.js";

const MAXIMUM_REPORTED_ERRORS = 40;
/** Enough warnings to be useful, few enough that they do not bury the errors. */
const MAXIMUM_REPORTED_WARNINGS = 15;

function describeList(heading: string, found: readonly string[], maximum: number): string[] {
  if (found.length === 0) return [];
  const notShown = found.length - maximum;
  return [
    "",
    heading,
    ...found.slice(0, maximum).map((line) => `  ${line}`),
    ...(notShown > 0 ? [`  … and ${notShown} more`] : []),
  ];
}

/** The errors and then the warnings of a run, each under a heading, as lines of a report. */
export function describeDiagnostics({ errorLines, warningLines }: LatexDiagnostics): string[] {
  return [
    ...describeList("errors:", errorLines, MAXIMUM_REPORTED_ERRORS),
    ...describeList("warnings:", warningLines, MAXIMUM_REPORTED_WARNINGS),
  ];
}
