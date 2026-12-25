import { readVerbatimEnvironment } from "../source/ignoredText/verbatimEnvironments.js";
import { maskLatexSource } from "../source/prepareLatexSource.js";
import { directoryOf, joinProjectPath } from "../source/projectPaths.js";
import type { ProjectSourceReader } from "./walkIncludedFiles.js";

const BEGIN_FILECONTENTS = /\\begin(?=\s*\{filecontents\*?\})/g;

function readFilecontents(source: string): { fileName: string; text: string }[] {
  return [...maskLatexSource(source).matchAll(BEGIN_FILECONTENTS)].flatMap((begin) => {
    const afterBegin = begin.index + begin[0].length;
    const environment = readVerbatimEnvironment(source, afterBegin, () => {});
    const fileName = /\{([^{}]*)\}$/.exec(source.slice(afterBegin, environment?.bodyStart))?.[1]?.trim();
    if (!environment || !fileName) return [];
    const body = source.slice(environment.bodyStart, environment.bodyEnd);
    return [{ fileName, text: body.slice(body.indexOf("\n") + 1) }];
  });
}

/**
 * The project as TeX finds it once the main file has run: with the files that its filecontents
 * environments write, most often a small .bib. A file the project has already keeps its own text,
 * as filecontents leaves an existing file alone.
 */
export async function withFilesWrittenByDocument(
  reader: ProjectSourceReader,
  rootPath: string,
): Promise<ProjectSourceReader> {
  const rootText = await reader.readTextFile(rootPath);
  const known = new Map([[rootPath, rootText]]);
  for (const { fileName, text } of readFilecontents(rootText)) {
    const withExtension = /\.[^./]+$/.test(fileName) ? fileName : `${fileName}.tex`;
    const path = joinProjectPath(directoryOf(rootPath), withExtension);
    if (path !== null && !reader.projectFiles.has(path) && !known.has(path)) known.set(path, text);
  }
  return {
    projectFiles: new Set([...reader.projectFiles, ...known.keys()]),
    readTextFile: async (path) => known.get(path) ?? (await reader.readTextFile(path)),
  };
}
