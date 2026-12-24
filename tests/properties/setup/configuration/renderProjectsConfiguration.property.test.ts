import fc from "fast-check";
import { describe, expect, it } from "vitest";

import type { ProjectsFileContents } from "../../../../src/config/projects/projectConfigurationFile.js";
import {
  type OverleafProjectRegistration,
  renderProjectsConfiguration,
  serializeProjectsConfiguration,
} from "../../../../src/setup/configuration/renderProjectsConfiguration.js";
import { projectAlias, writtenProjectId } from "../../config/projects/overleafProjectIds.js";
import { projectsFileLoader } from "../../config/projects/temporaryProjectsFile.js";

const loadProjectsFile = projectsFileLoader();

const projectName = fc.oneof(
  projectAlias.map((alias) => alias.trim()),
  fc.constantFrom("default", "constructor", "toString", "hasOwnProperty"),
);
const registration = (names: fc.Arbitrary<string>): fc.Arbitrary<OverleafProjectRegistration> =>
  fc.record({
    projectName: names,
    overleafProjectId: writtenProjectId.map((projectId) => projectId.toLowerCase()),
    overleafGitToken: fc.stringMatching(/^olp_[A-Za-z0-9]{4,12}$/),
  });

const existingConfiguration: fc.Arbitrary<ProjectsFileContents | undefined> = fc.option(
  fc.array(registration(projectName), { minLength: 1, maxLength: 3 }).chain((registrations) => {
    const projects = Object.fromEntries(
      registrations.map((written) => [
        written.projectName,
        { projectId: written.overleafProjectId, gitToken: written.overleafGitToken },
      ]),
    );
    return fc.record(
      { projects: fc.constant(projects), defaultProject: fc.constantFrom(...Object.keys(projects)) },
      { requiredKeys: ["projects"] },
    );
  }),
  { nil: undefined },
);

function expectedProjects(
  registrations: readonly OverleafProjectRegistration[],
  existing: ProjectsFileContents | undefined,
): Map<string, { projectId: string; gitToken: string | undefined }> {
  const projects = new Map(
    Object.entries(existing?.projects ?? {}).map(([name, project]) => [
      name,
      { projectId: project.projectId, gitToken: project.gitToken },
    ]),
  );
  for (const written of registrations) {
    for (const [name, project] of projects) {
      if (project.projectId === written.overleafProjectId) projects.delete(name);
    }
    projects.set(written.projectName, {
      projectId: written.overleafProjectId,
      gitToken: written.overleafGitToken,
    });
  }
  return projects;
}

describe("renderProjectsConfiguration properties", () => {
  it("writes a file the server loads back with every project once, and its newest token", () => {
    fc.assert(
      fc.property(
        fc.array(registration(projectName), { minLength: 1, maxLength: 4 }),
        existingConfiguration,
        (registrations, existing) => {
          const loaded = loadProjectsFile(
            serializeProjectsConfiguration(renderProjectsConfiguration(registrations, existing)),
          );
          expect(
            new Map(
              (loaded?.projects ?? []).map((project) => [
                project.projectName,
                { projectId: project.overleafProjectId, gitToken: project.overleafGitToken },
              ]),
            ),
          ).toEqual(expectedProjects(registrations, existing));
        },
      ),
    );
  });

  it("always names a default among several projects, and never moves one that is still registered", () => {
    fc.assert(
      fc.property(
        fc.array(registration(projectName), { minLength: 1, maxLength: 4 }),
        existingConfiguration,
        (registrations, existing) => {
          const rendered = renderProjectsConfiguration(registrations, existing);
          const names = Object.keys(rendered.projects);
          if (names.length === 1) expect(rendered.defaultProject).toBeUndefined();
          else expect(names).toContain(rendered.defaultProject);

          const defaultBefore = existing?.defaultProject;
          if (names.length > 1 && defaultBefore !== undefined && names.includes(defaultBefore)) {
            expect(rendered.defaultProject).toBe(defaultBefore);
          }
        },
      ),
    );
  });

  it("keeps a project registered under the name __proto__", () => {
    fc.assert(
      fc.property(registration(fc.constant("__proto__")), (written) => {
        expect(Object.keys(renderProjectsConfiguration([written]).projects)).toEqual(["__proto__"]);
      }),
    );
  });
});
