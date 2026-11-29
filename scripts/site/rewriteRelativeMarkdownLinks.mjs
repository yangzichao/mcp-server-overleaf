// Turns every relative Markdown link into an absolute URL, so a document read on the site, or
// inside llms-full.txt, links to pages that exist. A target the site republishes points at the
// site; anything else in the repository points at GitHub.
import { posix } from "node:path";
import {
  publishedImageNames,
  publishedMarkdownDocumentPaths,
  repositoryBlobBaseUrl,
  siteBaseUrl,
} from "./siteAddresses.mjs";

const inlineLinkPattern = /\]\(([^)\s]+)((?:\s+"[^"]*")?)\)/g;
const absoluteTargetPattern = /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i;
const codeFencePattern = /^\s*(?:```|~~~)/;

function absoluteUrlForRepositoryPath(repositoryPath) {
  if (publishedMarkdownDocumentPaths.includes(repositoryPath)) {
    return siteBaseUrl + repositoryPath;
  }
  const imageName = repositoryPath.startsWith("docs/assets/") && posix.basename(repositoryPath);
  if (imageName && publishedImageNames.includes(imageName)) {
    return `${siteBaseUrl}assets/${imageName}`;
  }
  return repositoryBlobBaseUrl + repositoryPath;
}

function absoluteLinkTarget(linkTarget, sourceRepositoryPath) {
  if (absoluteTargetPattern.test(linkTarget)) {
    return linkTarget;
  }
  const anchorStart = linkTarget.indexOf("#");
  const targetPath = anchorStart === -1 ? linkTarget : linkTarget.slice(0, anchorStart);
  const anchor = anchorStart === -1 ? "" : linkTarget.slice(anchorStart);
  const repositoryPath =
    targetPath === ""
      ? sourceRepositoryPath
      : posix.normalize(posix.join(posix.dirname(sourceRepositoryPath), targetPath));
  if (repositoryPath.startsWith("../")) {
    return linkTarget;
  }
  return absoluteUrlForRepositoryPath(repositoryPath) + anchor;
}

export function rewriteRelativeMarkdownLinks(markdownText, sourceRepositoryPath) {
  let insideCodeFence = false;
  return markdownText
    .split("\n")
    .map((line) => {
      if (codeFencePattern.test(line)) {
        insideCodeFence = !insideCodeFence;
        return line;
      }
      if (insideCodeFence) {
        return line;
      }
      return line.replace(
        inlineLinkPattern,
        (_wholeLink, linkTarget, linkTitle) =>
          `](${absoluteLinkTarget(linkTarget, sourceRepositoryPath)}${linkTitle})`,
      );
    })
    .join("\n");
}
