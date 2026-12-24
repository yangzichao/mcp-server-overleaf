const FIRST_DEFAULT_NAME = "paper";

/**
 * The name for a project nobody named: the one it is already registered under, or the first of
 * paper, paper2, paper3 that is free. `takenNames` maps every name in use to its project id.
 */
export function chooseProjectName(
  overleafProjectId: string,
  takenNames: ReadonlyMap<string, string>,
): string {
  for (const [projectName, takenByProjectId] of takenNames) {
    if (takenByProjectId === overleafProjectId) return projectName;
  }
  let projectName = FIRST_DEFAULT_NAME;
  for (let suffix = 2; takenNames.has(projectName); suffix += 1) {
    projectName = `${FIRST_DEFAULT_NAME}${suffix}`;
  }
  return projectName;
}
