// Builds the GitHub Pages site into _site/: the files in site/, the images it shows from
// docs/assets/, the README and user-facing guides as Markdown with absolute links, all of them
// joined as llms-full.txt, a sitemap with last-modified dates, and live npm and Glama numbers.
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { fetchGlamaRating, fetchNpmWeeklyDownloads } from "./fetchProjectStats.mjs";
import { fillTemplatePlaceholders } from "./fillTemplatePlaceholders.mjs";
import { publishMarkdownDocuments } from "./publishMarkdownDocuments.mjs";
import { readGitLastModifiedDate } from "./readGitLastModifiedDate.mjs";
import { renderLlmsFullText } from "./renderLlmsFullText.mjs";
import { renderSitemap } from "./renderSitemap.mjs";
import { publishedImageNames } from "./siteAddresses.mjs";

const repositoryRoot = fileURLToPath(new URL("../..", import.meta.url));
const siteSourceFolder = join(repositoryRoot, "site");
const siteOutputFolder = join(repositoryRoot, "_site");
const templatedSiteFiles = ["index.html", "llms.txt"];

async function readPlaceholderValues() {
  const [npmWeeklyDownloads, glamaRating, packageJsonText, lastCommitDate] = await Promise.all([
    fetchNpmWeeklyDownloads(),
    fetchGlamaRating(),
    readFile(join(repositoryRoot, "package.json"), "utf8"),
    readGitLastModifiedDate(repositoryRoot, ["."]),
  ]);
  return {
    npmWeeklyDownloads,
    glamaRating,
    version: JSON.parse(packageJsonText).version,
    lastUpdated: lastCommitDate ?? new Date().toISOString().slice(0, 10),
  };
}

async function renderTemplatedSiteFiles(placeholderValues) {
  for (const templateName of templatedSiteFiles) {
    const templateText = await readFile(join(siteSourceFolder, templateName), "utf8");
    const filledText = fillTemplatePlaceholders(templateText, placeholderValues, `site/${templateName}`);
    await writeFile(join(siteOutputFolder, templateName), filledText);
  }
}

await rm(siteOutputFolder, { recursive: true, force: true });
await cp(siteSourceFolder, siteOutputFolder, { recursive: true });
await mkdir(join(siteOutputFolder, "assets"), { recursive: true });
for (const imageName of publishedImageNames) {
  await cp(join(repositoryRoot, "docs/assets", imageName), join(siteOutputFolder, "assets", imageName));
}
const placeholderValues = await readPlaceholderValues();
await renderTemplatedSiteFiles(placeholderValues);
const publishedDocuments = await publishMarkdownDocuments(repositoryRoot, siteOutputFolder);
await writeFile(
  join(siteOutputFolder, "llms-full.txt"),
  renderLlmsFullText(publishedDocuments, placeholderValues.version),
);
await writeFile(join(siteOutputFolder, "sitemap.xml"), await renderSitemap(repositoryRoot));
