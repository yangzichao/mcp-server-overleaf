import type { ProjectsFileContents } from "../../config/projects/projectConfigurationFile.js";

export interface OverleafProjectRegistration {
  readonly projectName: string;
  readonly overleafProjectId: string;
  readonly overleafGitToken: string;
}

function isSameProject(projectId: string, registration: OverleafProjectRegistration): boolean {
  return projectId.toLowerCase() === registration.overleafProjectId.toLowerCase();
}

/**
 * The project a call reaches when it names none. Adding a project must not move it: the next edit
 * would land in another paper.
 */
function chooseDefaultProject(
  registrations: readonly OverleafProjectRegistration[],
  projects: ReadonlyMap<string, unknown>,
  existingConfiguration: ProjectsFileContents | undefined,
): string | undefined {
  const existingNames = Object.keys(existingConfiguration?.projects ?? {});
  // The same order in which the server chooses one.
  const impliedDefault = existingNames.length === 1 ? existingNames[0] : undefined;
  const existingDefault =
    existingConfiguration?.defaultProject ?? (existingNames.includes("default") ? "default" : impliedDefault);
  if (existingDefault === undefined) return registrations[0]?.projectName;
  if (projects.has(existingDefault)) return existingDefault;

  // Its project was registered again under a new name, and stays the default under that one.
  const existingDefaultId = existingConfiguration?.projects[existingDefault]?.projectId ?? "";
  return registrations.find((registration) => isSameProject(existingDefaultId, registration))?.projectName;
}

/**
 * The shape `loadProjectConfigurationFile` accepts. Keeping the token here rather than in
 * each client's own configuration means one file, with permissions the user controls,
 * instead of the same secret copied into Claude Desktop, Cursor and Codex.
 */
export function renderProjectsConfiguration(
  registrations: readonly OverleafProjectRegistration[],
  existingConfiguration?: ProjectsFileContents,
): ProjectsFileContents {
  // A Map rather than assignment to an object, where a project named "__proto__" would set the
  // prototype instead of adding a key.
  const projects = new Map(Object.entries(existingConfiguration?.projects ?? {}));
  for (const registration of registrations) {
    let displayName: string | undefined;
    for (const [projectName, project] of projects) {
      if (!isSameProject(project.projectId, registration)) continue;
      displayName = project.name;
      // The server refuses to start when one project has two names.
      if (projectName !== registration.projectName) projects.delete(projectName);
    }
    projects.set(registration.projectName, {
      ...(displayName ? { name: displayName } : {}),
      projectId: registration.overleafProjectId,
      gitToken: registration.overleafGitToken,
    });
  }

  const defaultProject =
    projects.size === 1 ? undefined : chooseDefaultProject(registrations, projects, existingConfiguration);
  return { ...(defaultProject ? { defaultProject } : {}), projects: Object.fromEntries(projects) };
}

export function serializeProjectsConfiguration(configuration: ProjectsFileContents): string {
  return `${JSON.stringify(configuration, null, 2)}\n`;
}
