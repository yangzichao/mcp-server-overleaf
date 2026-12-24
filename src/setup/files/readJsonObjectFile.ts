import { existsSync, readFileSync } from "node:fs";
import { SetupError } from "../setupError.js";

/**
 * The JSON object a configuration file holds, or undefined when there is no file or it is empty.
 *
 * Anything else stops setup. Files such as Cursor's mcp.json often hold comments, which JSON does
 * not have, and treating a file we cannot read as an empty one would write over every server it
 * lists.
 */
export function readJsonObjectFile(
  filePath: string,
  remedy: string,
): Readonly<Record<string, unknown>> | undefined {
  if (!existsSync(filePath)) return undefined;
  const contents = readFileSync(filePath, "utf8").replace(/^\uFEFF/, "");
  if (contents.trim() === "") return undefined;

  let parsed: unknown;
  try {
    parsed = JSON.parse(contents);
  } catch {
    // The parser's own message quotes the file, which can hold tokens.
    throw new SetupError(
      `${filePath} is not plain JSON, perhaps because of a comment or a trailing comma, so it was left as it is.`,
      remedy,
    );
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new SetupError(`${filePath} does not hold a JSON object, so it was left as it is.`, remedy);
  }
  return parsed as Record<string, unknown>;
}
