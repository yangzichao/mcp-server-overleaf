import type { SectionCommand } from "./sectionCommands.js";

/** An environment from its \begin to its \end, both given as the index of the command. */
export interface EnvironmentSpan {
  readonly begin: number;
  readonly end: number;
}

/** Every environment that is opened and closed in the file; one that is only opened or only closed is left out. */
export function pairEnvironments(commands: readonly SectionCommand[]): EnvironmentSpan[] {
  const spans: EnvironmentSpan[] = [];
  const open: { environment: string; begin: number }[] = [];
  for (const command of commands) {
    if (command.kind === "begin") open.push({ environment: command.environment, begin: command.index });
    if (command.kind !== "end") continue;
    const opened = open.findLastIndex(({ environment }) => environment === command.environment);
    if (opened === -1) continue;
    spans.push({ begin: open[opened]?.begin ?? 0, end: command.index });
    open.length = opened;
  }
  return spans.sort((left, right) => left.begin - right.begin);
}

/**
 * Where a section must end so that it holds whole environments only. A section inside
 * `appendices` or `CJK*` ends before the \end that closes the environment around it, and one
 * followed by such an environment ends before its \begin.
 */
export function endWithinEnvironments(
  spans: readonly EnvironmentSpan[],
  sectionStart: number,
  nextBoundary: number,
): number {
  let end = nextBoundary;
  for (const span of spans) {
    if (span.begin >= sectionStart) break;
    if (span.end > sectionStart) end = Math.min(end, span.end);
  }
  const cutByTheBoundary = spans.find(
    (span) => span.begin > sectionStart && span.begin < end && span.end > end,
  );
  return cutByTheBoundary?.begin ?? end;
}
