import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, resolve } from "node:path";
import { readJsonObjectFile } from "../files/readJsonObjectFile.js";
import { replaceFileKeepingPrevious } from "../files/replaceFileKeepingPrevious.js";
import type {
  ClientRegistrationOutcome,
  McpClientTarget,
  McpServerLaunchSpecification,
} from "./mcpClientTarget.js";
import { buildMcpServerEntry, describeManualEntry, isJsonObject } from "./mcpServerEntry.js";

interface JsonConfigurationClientDefinition {
  readonly id: string;
  readonly displayName: string;
  readonly configurationFilePath: string;
  /** Present once the application has run at least once, which is how we detect it. */
  readonly installationMarkerPath: string;
}

function claudeDesktopConfigurationFile(): string {
  if (process.platform === "darwin") {
    return resolve(homedir(), "Library", "Application Support", "Claude", "claude_desktop_config.json");
  }
  if (process.platform === "win32") {
    const applicationData = process.env.APPDATA?.trim() || resolve(homedir(), "AppData", "Roaming");
    return resolve(applicationData, "Claude", "claude_desktop_config.json");
  }
  return resolve(homedir(), ".config", "Claude", "claude_desktop_config.json");
}

function jsonConfigurationClientDefinitions(): readonly JsonConfigurationClientDefinition[] {
  const claudeDesktopFile = claudeDesktopConfigurationFile();
  return [
    {
      id: "claude-desktop",
      displayName: "Claude Desktop",
      configurationFilePath: claudeDesktopFile,
      installationMarkerPath: dirname(claudeDesktopFile),
    },
    {
      id: "cursor",
      displayName: "Cursor",
      configurationFilePath: resolve(homedir(), ".cursor", "mcp.json"),
      installationMarkerPath: resolve(homedir(), ".cursor"),
    },
  ];
}

type JsonObject = Readonly<Record<string, unknown>>;

/**
 * Merged rather than replaced. These files hold every MCP server the person has set up,
 * and overwriting one to add ours would silently disconnect the rest.
 */
export function mergeMcpServerIntoConfiguration(
  existingConfiguration: JsonObject,
  launch: McpServerLaunchSpecification,
): JsonObject & { readonly mcpServers: JsonObject } {
  const existingServers = isJsonObject(existingConfiguration.mcpServers)
    ? existingConfiguration.mcpServers
    : {};
  return {
    ...existingConfiguration,
    mcpServers: {
      ...existingServers,
      [launch.serverName]: buildMcpServerEntry(launch, existingServers[launch.serverName]),
    },
  };
}

class JsonConfigurationClientTarget implements McpClientTarget {
  constructor(private readonly definition: JsonConfigurationClientDefinition) {}

  get id(): string {
    return this.definition.id;
  }

  get displayName(): string {
    return this.definition.displayName;
  }

  isAvailable(): Promise<boolean> {
    return Promise.resolve(existsSync(this.definition.installationMarkerPath));
  }

  isAlreadyRegistered(launch: McpServerLaunchSpecification): Promise<boolean> {
    const servers = this.readExistingConfiguration(launch).mcpServers;
    return Promise.resolve(isJsonObject(servers) && servers[launch.serverName] !== undefined);
  }

  register(launch: McpServerLaunchSpecification): Promise<ClientRegistrationOutcome> {
    const { configurationFilePath } = this.definition;
    const merged = mergeMcpServerIntoConfiguration(this.readExistingConfiguration(launch), launch);
    const previousPath = replaceFileKeepingPrevious(
      configurationFilePath,
      `${JSON.stringify(merged, null, 2)}\n`,
      { holdsSecret: false },
    );
    const backupNote = previousPath ? `, and kept the previous file at ${previousPath}` : "";
    return Promise.resolve({
      detail: `${this.definition.displayName}: added "${launch.serverName}" to ${configurationFilePath}${backupNote}`,
      restartRequired: true,
    });
  }

  private readExistingConfiguration(launch: McpServerLaunchSpecification): JsonObject {
    return (
      readJsonObjectFile(
        this.definition.configurationFilePath,
        `Add "${launch.serverName}" to its mcpServers yourself:\n${describeManualEntry(launch)}`,
      ) ?? {}
    );
  }
}

export function jsonConfigurationClientTargets(): readonly McpClientTarget[] {
  return jsonConfigurationClientDefinitions().map(
    (definition) => new JsonConfigurationClientTarget(definition),
  );
}
