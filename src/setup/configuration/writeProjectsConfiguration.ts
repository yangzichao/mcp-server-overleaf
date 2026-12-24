import type { ProjectsFileContents } from "../../config/projects/projectConfigurationFile.js";
import { replaceFileKeepingPrevious } from "../files/replaceFileKeepingPrevious.js";
import {
  type OverleafProjectRegistration,
  renderProjectsConfiguration,
  serializeProjectsConfiguration,
} from "./renderProjectsConfiguration.js";
import { projectsConfigurationFilePath } from "./userConfigurationPaths.js";

export interface WrittenProjectsConfiguration {
  readonly filePath: string;
  readonly previousPath: string | undefined;
  readonly configuration: ProjectsFileContents;
}

export function writeProjectsConfiguration(
  registrations: readonly OverleafProjectRegistration[],
  existingConfiguration: ProjectsFileContents | undefined,
  environment: NodeJS.ProcessEnv = process.env,
): WrittenProjectsConfiguration {
  const filePath = projectsConfigurationFilePath(environment);
  const configuration = renderProjectsConfiguration(registrations, existingConfiguration);
  const previousPath = replaceFileKeepingPrevious(filePath, serializeProjectsConfiguration(configuration), {
    holdsSecret: true,
  });
  return { filePath, previousPath, configuration };
}
