// Copies the README and the user-facing guides to the site at their repository paths, with
// relative links made absolute. Returns each document so llms-full.txt can join them.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { rewriteRelativeMarkdownLinks } from "./rewriteRelativeMarkdownLinks.mjs";
import { publishedMarkdownDocumentPaths } from "./siteAddresses.mjs";

export async function publishMarkdownDocuments(repositoryRoot, siteOutputFolder) {
  const publishedDocuments = [];
  for (const repositoryPath of publishedMarkdownDocumentPaths) {
    const sourceText = await readFile(join(repositoryRoot, repositoryPath), "utf8");
    const publishedText = rewriteRelativeMarkdownLinks(sourceText, repositoryPath);
    const outputPath = join(siteOutputFolder, repositoryPath);
    await mkdir(dirname(outputPath), { recursive: true });
    await writeFile(outputPath, publishedText);
    publishedDocuments.push({ repositoryPath, publishedText });
  }
  return publishedDocuments;
}
