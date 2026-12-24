import { chooseProjectName } from "./inputs/chooseProjectName.js";
import { parseOverleafProjectReference } from "./inputs/parseOverleafProjectReference.js";
import type { SetupOptions } from "./parseSetupOptions.js";
import type { ConsolePrompt } from "./prompts/consolePrompt.js";
import { writeLine } from "./prompts/consolePrompt.js";
import { SetupError } from "./setupError.js";

export interface CollectedProject {
  readonly projectName: string;
  readonly overleafProjectId: string;
}

/** Every project name in use, with its project id. */
export type RegisteredProjectNames = ReadonlyMap<string, string>;

const TOKEN_PAGE = "https://www.overleaf.com/user/settings";

export function collectProjectsFromOptions(
  options: SetupOptions,
  registeredNames: RegisteredProjectNames,
): readonly CollectedProject[] {
  const requested = options.projects.map((project) => ({
    projectName: project.projectName,
    overleafProjectId: parseOverleafProjectReference(project.reference),
  }));

  const takenNames = new Map(registeredNames);
  const namesGivenHere = new Map<string, string>();
  for (const { projectName, overleafProjectId } of requested) {
    if (!projectName) continue;
    if ((namesGivenHere.get(projectName) ?? overleafProjectId) !== overleafProjectId) {
      throw new SetupError(`Two different projects are called "${projectName}".`);
    }
    namesGivenHere.set(projectName, overleafProjectId);
    takenNames.set(projectName, overleafProjectId);
  }

  return requested.map(({ projectName: givenName, overleafProjectId }) => {
    const projectName = givenName || chooseProjectName(overleafProjectId, takenNames);
    takenNames.set(projectName, overleafProjectId);
    return { projectName, overleafProjectId };
  });
}

async function askForProjectName(
  prompt: ConsolePrompt,
  overleafProjectId: string,
  takenNames: RegisteredProjectNames,
): Promise<string> {
  const suggestedName = chooseProjectName(overleafProjectId, takenNames);
  for (;;) {
    const projectName = await prompt.askForLine("A short name for it", suggestedName);
    const takenByProjectId = takenNames.get(projectName);
    if (takenByProjectId === undefined || takenByProjectId === overleafProjectId) return projectName;
    writeLine(`"${projectName}" is already the name of project ${takenByProjectId}. Choose another.`);
  }
}

export async function askForProjects(
  prompt: ConsolePrompt,
  registeredNames: RegisteredProjectNames,
): Promise<readonly CollectedProject[]> {
  writeLine("Open the project in Overleaf and copy the address from the browser's address bar.");
  const takenNames = new Map(registeredNames);
  const projects: CollectedProject[] = [];
  do {
    const reference = await prompt.askForLine("Overleaf project address");
    if (!reference) throw new SetupError("No project address was given.");
    const overleafProjectId = parseOverleafProjectReference(reference);
    const projectName = await askForProjectName(prompt, overleafProjectId, takenNames);
    takenNames.set(projectName, overleafProjectId);
    projects.push({ projectName, overleafProjectId });
  } while (await prompt.askToConfirm("Add another project?", false));
  return projects;
}

export function readTokenFromStandardInput(): Promise<string> {
  return new Promise((resolveToken, rejectToken) => {
    let received = "";
    process.stdin.setEncoding("utf8");
    process.stdin.on("data", (chunk) => {
      received += chunk;
    });
    process.stdin.on("end", () => resolveToken(received.trim()));
    process.stdin.on("error", rejectToken);
  });
}

export async function askForToken(prompt: ConsolePrompt): Promise<string> {
  writeLine();
  writeLine(`Generate a git authentication token at ${TOKEN_PAGE}, under Git integration.`);
  writeLine("It is not shown as you type, and it is stored in one file only you can read.");
  const token = await prompt.askForHiddenLine("Overleaf git token");
  if (!token) throw new SetupError("No token was given.");
  if (!token.startsWith("olp_")) {
    writeLine("That does not look like an Overleaf token, which starts with olp_. Checking it anyway.");
  }
  return token;
}
