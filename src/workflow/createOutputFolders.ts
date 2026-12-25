import { mkdir, readdir } from "node:fs/promises";
import { join } from "node:path";

async function foldersInside(directory: string, relativeFolder = ""): Promise<string[]> {
  const entries = await readdir(join(directory, relativeFolder), { withFileTypes: true });
  const folders = entries
    .filter((entry) => entry.isDirectory() && entry.name !== ".git")
    .map((entry) => join(relativeFolder, entry.name));
  const nested = await Promise.all(folders.map((folder) => foldersInside(directory, folder)));
  return [...folders, ...nested.flat()];
}

/**
 * Gives the build directory every folder the paper has. TeX writes `chapters/intro.aux` for
 * `\include{chapters/intro}` and creates no folder for it. On Overleaf the folder is there, because
 * the output goes beside the sources. latexmk creates it only after reading TeX's complaint in
 * the form that -file-line-error changes.
 */
export async function createOutputFolders(paperDirectory: string, buildDirectory: string): Promise<void> {
  const folders = await foldersInside(paperDirectory);
  await mkdir(buildDirectory, { recursive: true });
  await Promise.all(folders.map((folder) => mkdir(join(buildDirectory, folder), { recursive: true })));
}
