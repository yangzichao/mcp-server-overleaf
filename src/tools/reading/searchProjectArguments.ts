import * as z from "zod/v4";

import { formatSearchMatches, searchProjectFiles } from "../../latex/searchProjectFiles.js";
import { projectArgument } from "../projectArgument.js";
import { truncateForModel } from "../toolContext.js";
import { toolInput } from "../toolInput.js";

const DEFAULT_MAXIMUM_MATCHES = 100;
const LARGEST_MAXIMUM_MATCHES = 500;

/** The arguments and the shared words of search_project, which has a clone and an editor version. */
export const searchProjectInput = toolInput({
  project: projectArgument,
  query: z
    .string()
    .describe(
      "What to look for. Literal text by default, so LaTeX backslashes need no escaping; a regular expression when isRegularExpression is true.",
    ),
  isRegularExpression: z
    .boolean()
    .optional()
    .describe("Treat query as a regular expression instead of literal text (default false)."),
  maximumMatches: z
    .number()
    .int()
    .positive()
    .max(LARGEST_MAXIMUM_MATCHES)
    .optional()
    .describe("Stop after this many matches, between 1 and 500 (default 100)."),
});

type SearchProjectInput = z.infer<typeof searchProjectInput>;

export const SEARCH_PROJECT_TITLE = "Search the project";

export const SEARCH_PROJECT_PURPOSE =
  "Search the project's text sources for a literal string or a regular expression, returning matching lines as path:line: text. " +
  "Use it to find where a term, citation key, label or command appears when you do not know which file holds it; once you do, use read_file, with sectionTitle for one section, and use read_project (view files) to find a file by name. ";

export const SEARCH_PROJECT_MATCHING =
  "Both modes are case-insensitive and match one line at a time, so a pattern cannot span lines. " +
  "A regular expression uses JavaScript syntax, sees the first 4,000 characters of each line, and is abandoned with an error after 10 seconds; an invalid one fails with its syntax error. " +
  "maximumMatches counts matching lines, taken in path order.";

/** Runs the search and says so when it stopped early, since a cut list reads like a complete one. */
export async function searchAndDescribeMatches(
  { query, isRegularExpression = false, maximumMatches = DEFAULT_MAXIMUM_MATCHES }: SearchProjectInput,
  project: {
    readonly trackedFiles: readonly string[];
    readonly readTextFile: (path: string) => Promise<string>;
  },
): Promise<string> {
  // One more than asked for, which is how a list that ends exactly at the limit is told apart.
  const found = await searchProjectFiles({
    ...project,
    query,
    isRegularExpression,
    maximumMatches: maximumMatches + 1,
  });
  if (found.length === 0) return `No matches for "${query}".`;

  const matches = truncateForModel(formatSearchMatches(found.slice(0, maximumMatches)));
  if (found.length <= maximumMatches) return matches;
  const nextStep =
    maximumMatches < LARGEST_MAXIMUM_MATCHES
      ? `Raise maximumMatches, up to ${LARGEST_MAXIMUM_MATCHES}, or make the query narrower.`
      : "Make the query narrower to see the rest.";
  return `${matches}\n\nStopped after ${maximumMatches} matches; there are more. ${nextStep}`;
}
