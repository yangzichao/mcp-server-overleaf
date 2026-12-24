import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { SetupError } from "../setupError.js";
import type {
  ClientRegistrationOutcome,
  McpClientTarget,
  McpServerLaunchSpecification,
} from "./mcpClientTarget.js";

const execFileAsync = promisify(execFile);

interface CommandLineClientDefinition {
  readonly id: string;
  readonly displayName: string;
  readonly executable: string;
  readonly configurationDescription: string;
  buildAddArguments(launch: McpServerLaunchSpecification): readonly string[];
  buildRemoveArguments(serverName: string): readonly string[];
  buildGetArguments(serverName: string): readonly string[];
}

/** Both CLIs take `--env KEY=value`. */
function environmentArguments(launch: McpServerLaunchSpecification): readonly string[] {
  return Object.entries(launch.environment).flatMap(([name, value]) => ["--env", `${name}=${value}`]);
}

/**
 * The server name comes before the options in both, so neither CLI can mistake it for the
 * value of a preceding flag. Everything after `--` is the command the client will spawn.
 */
export const CLAUDE_CODE_CLIENT: CommandLineClientDefinition = {
  id: "claude-code",
  displayName: "Claude Code",
  executable: "claude",
  configurationDescription: "the user scope, available in every project",
  buildAddArguments: (launch) => [
    "mcp",
    "add",
    launch.serverName,
    "--scope",
    "user",
    "--transport",
    "stdio",
    ...environmentArguments(launch),
    "--",
    launch.command,
    ...launch.args,
  ],
  buildRemoveArguments: (serverName) => ["mcp", "remove", serverName, "--scope", "user"],
  buildGetArguments: (serverName) => ["mcp", "get", serverName],
};

export const CODEX_CLIENT: CommandLineClientDefinition = {
  id: "codex",
  displayName: "Codex",
  executable: "codex",
  configurationDescription: "~/.codex/config.toml, shared by the Codex CLI, desktop and IDE extension",
  buildAddArguments: (launch) => [
    "mcp",
    "add",
    launch.serverName,
    ...environmentArguments(launch),
    "--",
    launch.command,
    ...launch.args,
  ],
  buildRemoveArguments: (serverName) => ["mcp", "remove", serverName],
  buildGetArguments: (serverName) => ["mcp", "get", serverName],
};

interface ClientCommandResult {
  readonly succeeded: boolean;
  readonly output: string;
}

async function runClientCommand(executable: string, args: readonly string[]): Promise<ClientCommandResult> {
  try {
    const { stdout, stderr } = await execFileAsync(executable, [...args], { timeout: 60_000 });
    return { succeeded: true, output: `${stdout}\n${stderr}`.trim() };
  } catch (error) {
    const failure = error as { stdout?: string; stderr?: string; message?: string };
    const printed = `${failure.stderr ?? ""}\n${failure.stdout ?? ""}`.trim();
    return { succeeded: false, output: printed || (failure.message ?? String(error)) };
  }
}

function describeCommand(executable: string, args: readonly string[]): string {
  return [executable, ...args]
    .map((part) => (/^[\w@%+=:,./-]+$/.test(part) ? part : `'${part.replaceAll("'", "'\\''")}'`))
    .join(" ");
}

class CommandLineClientTarget implements McpClientTarget {
  constructor(private readonly definition: CommandLineClientDefinition) {}

  get id(): string {
    return this.definition.id;
  }

  get displayName(): string {
    return this.definition.displayName;
  }

  get replacementWarning(): string {
    return "Environment variables set on it are not carried over.";
  }

  async isAvailable(): Promise<boolean> {
    return (await runClientCommand(this.definition.executable, ["--version"])).succeeded;
  }

  async isAlreadyRegistered(launch: McpServerLaunchSpecification): Promise<boolean> {
    const getArguments = this.definition.buildGetArguments(launch.serverName);
    return (await runClientCommand(this.definition.executable, getArguments)).succeeded;
  }

  async register(launch: McpServerLaunchSpecification): Promise<ClientRegistrationOutcome> {
    const { displayName, executable } = this.definition;
    const addArguments = this.definition.buildAddArguments(launch);

    let added = await runClientCommand(executable, addArguments);
    let removedEarlierRegistration = false;
    // Removing only once the name proves to be the obstacle: a client that refuses for any other
    // reason, such as an option it is too old to know, keeps the registration it has.
    if (!added.succeeded && /already exists/i.test(added.output)) {
      const removeArguments = this.definition.buildRemoveArguments(launch.serverName);
      removedEarlierRegistration = (await runClientCommand(executable, removeArguments)).succeeded;
      added = await runClientCommand(executable, addArguments);
    }
    if (!added.succeeded) {
      const reason = added.output.split("\n").slice(0, 2).join(" ");
      const lostRegistration = removedEarlierRegistration ? " Its earlier registration is gone." : "";
      throw new SetupError(
        `${displayName} refused to register the server: ${reason}.${lostRegistration}`,
        `To add it by hand, run:\n${describeCommand(executable, addArguments)}`,
      );
    }
    return {
      detail: `${displayName}: added "${launch.serverName}" to ${this.definition.configurationDescription}`,
      restartRequired: this.definition.id !== "claude-code",
    };
  }
}

export function commandLineClientTargets(): readonly McpClientTarget[] {
  return [new CommandLineClientTarget(CLAUDE_CODE_CLIENT), new CommandLineClientTarget(CODEX_CLIENT)];
}
