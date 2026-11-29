// llms-full.txt: the README and every published guide in one file, each headed by the URL it
// is published at, for an agent that wants the whole documentation in a single fetch.
import { siteBaseUrl } from "./siteAddresses.mjs";

export function renderLlmsFullText(publishedDocuments, packageVersion) {
  const introduction = [
    "# mcp-server-overleaf: full documentation",
    "",
    `Version ${packageVersion}. This file joins the README and every guide published at ${siteBaseUrl}.`,
    `Each part starts with the URL it is published at. The short index is ${siteBaseUrl}llms.txt.`,
  ].join("\n");
  const parts = publishedDocuments.map(
    ({ repositoryPath, publishedText }) =>
      `Source: ${siteBaseUrl}${repositoryPath}\n\n${publishedText.trim()}`,
  );
  return `${[introduction, ...parts].join("\n\n---\n\n")}\n`;
}
