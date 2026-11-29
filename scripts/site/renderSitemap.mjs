// sitemap.xml for every page the site serves, each with the date its sources last changed.
import { readGitLastModifiedDate } from "./readGitLastModifiedDate.mjs";
import { publishedMarkdownDocumentPaths, siteBaseUrl } from "./siteAddresses.mjs";

function sitemapEntries() {
  return [
    { sitePath: "", sourcePaths: ["site/index.html"] },
    { sitePath: "llms.txt", sourcePaths: ["site/llms.txt", "package.json"] },
    { sitePath: "llms-full.txt", sourcePaths: publishedMarkdownDocumentPaths },
    ...publishedMarkdownDocumentPaths.map((repositoryPath) => ({
      sitePath: repositoryPath,
      sourcePaths: [repositoryPath],
    })),
  ];
}

export async function renderSitemap(repositoryRoot) {
  const urlElements = [];
  for (const { sitePath, sourcePaths } of sitemapEntries()) {
    const lastModifiedDate = await readGitLastModifiedDate(repositoryRoot, sourcePaths);
    const lastModifiedElement = lastModifiedDate ? `<lastmod>${lastModifiedDate}</lastmod>` : "";
    urlElements.push(`  <url><loc>${siteBaseUrl}${sitePath}</loc>${lastModifiedElement}</url>`);
  }
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urlElements,
    "</urlset>",
    "",
  ].join("\n");
}
