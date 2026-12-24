import {
  type ProjectsFileContents,
  parseProjectsFileContents,
} from "../../config/projects/projectConfigurationFile.js";
import { readJsonObjectFile } from "../files/readJsonObjectFile.js";
import { SetupError } from "../setupError.js";
import { projectsConfigurationFilePath } from "./userConfigurationPaths.js";

/** What an earlier setup wrote, or undefined when this is the first one. */
export function readProjectsConfiguration(
  environment: NodeJS.ProcessEnv = process.env,
): ProjectsFileContents | undefined {
  const filePath = projectsConfigurationFilePath(environment);
  const remedy =
    "It can hold the only copy of your Overleaf tokens. Correct it, or move it away, then run setup again.";
  const contents = readJsonObjectFile(filePath, remedy);
  if (contents === undefined) return undefined;
  const configuration = parseProjectsFileContents(contents);
  if (!configuration) {
    throw new SetupError(
      `${filePath} is not a valid projects configuration, so it was left as it is.`,
      remedy,
    );
  }
  return configuration;
}
