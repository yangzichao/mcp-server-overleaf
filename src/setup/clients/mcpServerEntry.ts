import type { McpServerLaunchSpecification } from "./mcpClientTarget.js";

/**
 * Settings that would keep the server from using the projects.json setup writes: with one of
 * these it takes its projects or its token from somewhere else, or looks for a default project
 * that is not there.
 */
const VARIABLES_REPLACED_BY_SETUP: readonly string[] = [
  "OVERLEAF_GIT_TOKEN",
  "OVERLEAF_GIT_TOKEN_FILE",
  "OVERLEAF_PROJECTS",
  "OVERLEAF_PROJECT_ID",
  "OVERLEAF_PROJECT_NAME",
  "OVERLEAF_PROJECTS_CONFIG",
  "OVERLEAF_DEFAULT_PROJECT",
];

type JsonObject = Readonly<Record<string, unknown>>;

export function isJsonObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** What a client's JSON configuration says about a server: the entry this server gets. */
export function buildMcpServerEntry(
  launch: McpServerLaunchSpecification,
  existingEntry?: unknown,
): JsonObject {
  // An entry with a url is a remote server, which has nothing a local one can keep.
  const kept = isJsonObject(existingEntry) && !("url" in existingEntry) ? existingEntry : {};
  const keptEnvironment = Object.entries(isJsonObject(kept.env) ? kept.env : {}).filter(
    ([name]) => !VARIABLES_REPLACED_BY_SETUP.includes(name),
  );
  const environment = { ...Object.fromEntries(keptEnvironment), ...launch.environment };
  const { env: _replacedEnvironment, ...otherSettings } = kept;
  return {
    ...otherSettings,
    command: launch.command,
    args: [...launch.args],
    ...(Object.keys(environment).length > 0 ? { env: environment } : {}),
  };
}

/** The entry as text to paste into a configuration file setup does not write. */
export function describeManualEntry(launch: McpServerLaunchSpecification): string {
  return JSON.stringify({ mcpServers: { [launch.serverName]: buildMcpServerEntry(launch) } }, null, 2);
}
