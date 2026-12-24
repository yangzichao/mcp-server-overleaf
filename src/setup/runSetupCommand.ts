import type { ProjectsFileContents } from "../config/projects/projectConfigurationFile.js";
import { collectAvailableClients, NO_CLIENTS } from "./clients/collectAvailableClients.js";
import type { McpServerLaunchSpecification } from "./clients/mcpClientTarget.js";
import { registerWithClients } from "./clients/registerWithClients.js";
import {
  askForProjects,
  askForToken,
  type CollectedProject,
  collectProjectsFromOptions,
  type RegisteredProjectNames,
  readTokenFromStandardInput,
} from "./collectSetupInputs.js";
import { readProjectsConfiguration } from "./configuration/readProjectsConfiguration.js";
import { launchEnvironment } from "./configuration/userConfigurationPaths.js";
import { writeProjectsConfiguration } from "./configuration/writeProjectsConfiguration.js";
import { parseSetupOptions, type SetupOptions } from "./parseSetupOptions.js";
import { ConsolePrompt, writeLine } from "./prompts/consolePrompt.js";
import {
  reportFailedRegistrations,
  reportManualConfiguration,
  reportRegistrations,
} from "./reportSetupResult.js";
import { resolveServerEntryPoint } from "./runtime/resolveServerEntryPoint.js";
import { SetupError } from "./setupError.js";
import { checkPrerequisites } from "./verification/checkPrerequisites.js";
import { verifyOverleafAccess } from "./verification/verifyOverleafAccess.js";

interface SetupInputs {
  readonly projects: readonly CollectedProject[];
  readonly overleafGitToken: string;
}

async function collectInputs(
  options: SetupOptions,
  registeredNames: RegisteredProjectNames,
): Promise<SetupInputs> {
  const projectsFromOptions = collectProjectsFromOptions(options, registeredNames);
  if (options.readTokenFromStandardInput) {
    if (projectsFromOptions.length === 0) {
      throw new SetupError("--token-stdin needs at least one --project as well.");
    }
    const overleafGitToken = await readTokenFromStandardInput();
    if (!overleafGitToken) throw new SetupError("--token-stdin was given, but standard input held no token.");
    return { projects: projectsFromOptions, overleafGitToken };
  }
  if (!process.stdin.isTTY) {
    throw new SetupError(
      "This terminal cannot ask questions.",
      "Run it interactively, or pass --project <url> and pipe the token in with --token-stdin.",
    );
  }

  const prompt = new ConsolePrompt();
  try {
    const projects =
      projectsFromOptions.length > 0 ? projectsFromOptions : await askForProjects(prompt, registeredNames);
    return { projects, overleafGitToken: await askForToken(prompt) };
  } finally {
    prompt.close();
  }
}

function projectNamesIn(configuration: ProjectsFileContents | undefined): RegisteredProjectNames {
  return new Map(
    Object.entries(configuration?.projects ?? {}).map(([projectName, project]) => [
      projectName,
      project.projectId.toLowerCase(),
    ]),
  );
}

/**
 * One command from an empty machine to a working client: check the tools, take the two
 * things only the user has, prove they reach Overleaf, and write the configuration each
 * installed client actually reads. Every step that can fail says what to do about it.
 */
export async function runSetupCommand(argv: readonly string[]): Promise<void> {
  const options = parseSetupOptions(argv);

  const prerequisites = await checkPrerequisites();
  writeLine(`Node ${prerequisites.nodeVersion} and ${prerequisites.gitVersion} are ready.`);

  // Read before asking for anything, because a file that cannot be extended ends setup.
  const existingConfiguration = readProjectsConfiguration();
  const { projects, overleafGitToken } = await collectInputs(options, projectNamesIn(existingConfiguration));

  const overleafGitBaseUrl = process.env.OVERLEAF_GIT_BASE_URL?.trim();
  for (const project of projects) {
    await verifyOverleafAccess({
      overleafProjectId: project.overleafProjectId,
      overleafGitToken,
      ...(overleafGitBaseUrl ? { overleafGitBaseUrl } : {}),
    });
    writeLine(`Overleaf accepted the token for ${project.projectName} (${project.overleafProjectId}).`);
  }

  const written = writeProjectsConfiguration(
    projects.map((project) => ({ ...project, overleafGitToken })),
    existingConfiguration,
  );
  if (written.previousPath) writeLine(`Kept the previous configuration at ${written.previousPath}.`);
  if (written.configuration.defaultProject) {
    writeLine(`A request that names no project uses "${written.configuration.defaultProject}".`);
  }

  const entryPoint = await resolveServerEntryPoint();
  if (entryPoint.installedFreshly) {
    writeLine(`Installed the server at ${entryPoint.entryPointPath}.`);
  }

  const launch: McpServerLaunchSpecification = {
    serverName: options.serverName,
    command: entryPoint.command,
    args: entryPoint.args,
    environment: launchEnvironment(),
  };
  const clients = await collectAvailableClients(options.clientIds);
  if (clients.length === 0 && !options.clientIds.includes(NO_CLIENTS)) reportManualConfiguration(launch);

  const { outcomes, failures } = await registerWithClients(clients, launch, {
    replaceWithoutAsking: options.acceptDefaults,
    canAsk: !options.readTokenFromStandardInput && Boolean(process.stdin.isTTY),
  });
  if (outcomes.length > 0) reportRegistrations(outcomes, written.filePath, options.serverName);
  else writeLine(`Wrote ${written.filePath}. No client was registered.`);
  reportFailedRegistrations(failures);
}
