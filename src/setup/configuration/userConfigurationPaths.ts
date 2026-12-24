import { homedir } from "node:os";
import { isAbsolute, resolve } from "node:path";
import { SetupError } from "../setupError.js";

/** Matches where the server already looks for a per-user `projects.json`. */
function userConfigurationDirectory(environment: NodeJS.ProcessEnv = process.env): string {
  const configurationRoot =
    environment.XDG_CONFIG_HOME?.trim() ||
    (process.platform === "win32" ? environment.APPDATA?.trim() : undefined) ||
    resolve(homedir(), ".config");
  if (!isAbsolute(configurationRoot)) {
    throw new SetupError("The user configuration directory is not an absolute path.");
  }
  return resolve(configurationRoot, "overleaf-mcp");
}

/**
 * The server already discovers this file on its own, so a client configuration written by
 * setup needs no environment variables at all. Configuration also lives outside the
 * installation on purpose: an npx cache entry is disposable and would take the token with it.
 */
export function projectsConfigurationFilePath(environment: NodeJS.ProcessEnv = process.env): string {
  return resolve(userConfigurationDirectory(environment), "projects.json");
}

/**
 * What a client has to pass for the server to find that file. A desktop application does not see
 * an XDG_CONFIG_HOME exported by the shell setup runs in, and its server would look in
 * ~/.config instead.
 */
export function launchEnvironment(
  environment: NodeJS.ProcessEnv = process.env,
): Readonly<Record<string, string>> {
  const { XDG_CONFIG_HOME: _shellSetting, ...withoutShellSetting } = environment;
  const filePath = projectsConfigurationFilePath(environment);
  return filePath === projectsConfigurationFilePath(withoutShellSetting)
    ? {}
    : { OVERLEAF_PROJECTS_CONFIG: filePath };
}

/** Where a client-launchable copy of the server is kept when the running one is disposable. */
export function pinnedRuntimeDirectory(): string {
  return resolve(homedir(), ".overleaf-mcp", "runtime");
}
