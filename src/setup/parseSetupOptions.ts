import { NO_CLIENTS, supportedClientIds } from "./clients/collectAvailableClients.js";
import { SetupError } from "./setupError.js";

interface RequestedProject {
  readonly reference: string;
  readonly projectName?: string;
}

export interface SetupOptions {
  readonly projects: readonly RequestedProject[];
  readonly serverName: string;
  readonly clientIds: readonly string[];
  readonly readTokenFromStandardInput: boolean;
  readonly acceptDefaults: boolean;
}

const SETUP_USAGE = `mcp-server-overleaf setup - connect this computer's AI clients to Overleaf

  mcp-server-overleaf setup                    ask for the project and token, then register
  mcp-server-overleaf setup --project <url>    take the project from the command line

Options:
  --project <url|id>     Overleaf project address, or name=address. Repeatable.
  --server-name <name>   name the clients will show for this server (default: overleaf)
  --clients <a,b>        only these clients: claude-code, codex, claude-desktop, cursor
  --clients none         write the configuration but register with nothing
  --token-stdin          read the Overleaf git token from standard input
  --yes                  accept the defaults and replace an existing registration
`;

function splitNamedProject(value: string): RequestedProject {
  const separator = value.indexOf("=");
  // A "/" or "?" before the "=" means it sits inside an address, such as a query string.
  if (separator <= 0 || /[/?]/.test(value.slice(0, separator))) return { reference: value };
  return {
    projectName: value.slice(0, separator).trim(),
    reference: value.slice(separator + 1).trim(),
  };
}

function requireValue(argv: readonly string[], index: number, flag: string): string {
  const value = argv[index];
  if (value === undefined || value.startsWith("--")) {
    throw new SetupError(`${flag} needs a value.\n\n${SETUP_USAGE}`);
  }
  return value;
}

function parseClientIds(value: string): readonly string[] {
  const clientIds = value
    .split(",")
    .map((identifier) => identifier.trim())
    .filter(Boolean);
  const knownIds = [...supportedClientIds(), NO_CLIENTS];
  const unknownId = clientIds.find((identifier) => !knownIds.includes(identifier));
  if (unknownId !== undefined) {
    throw new SetupError(`There is no client called "${unknownId}". Choose from ${knownIds.join(", ")}.`);
  }
  return clientIds;
}

export function parseSetupOptions(argv: readonly string[]): SetupOptions {
  const projects: RequestedProject[] = [];
  let serverName = "overleaf";
  let clientIds: readonly string[] = [];
  let readTokenFromStandardInput = false;
  let acceptDefaults = false;

  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    switch (argument) {
      case "--project":
        projects.push(splitNamedProject(requireValue(argv, index + 1, "--project")));
        index += 1;
        break;
      case "--server-name":
        serverName = requireValue(argv, index + 1, "--server-name");
        index += 1;
        break;
      case "--clients":
        clientIds = parseClientIds(requireValue(argv, index + 1, "--clients"));
        index += 1;
        break;
      case "--token-stdin":
        readTokenFromStandardInput = true;
        break;
      case "--yes":
      case "-y":
        acceptDefaults = true;
        break;
      case "--help":
      case "-h":
        process.stdout.write(SETUP_USAGE);
        return process.exit(0);
      default:
        throw new SetupError(`Unknown setup argument "${argument}".\n\n${SETUP_USAGE}`);
    }
  }

  return { projects, serverName, clientIds, readTokenFromStandardInput, acceptDefaults };
}
