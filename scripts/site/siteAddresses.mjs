// Where the site lives, and which repository files it republishes. Every published Markdown
// file keeps its repository path, so a relative link between two of them still resolves.
export const siteBaseUrl = "https://yangzichao.github.io/mcp-server-overleaf/";
export const repositoryBlobBaseUrl = "https://github.com/yangzichao/mcp-server-overleaf/blob/main/";

export const publishedMarkdownDocumentPaths = [
  "README.md",
  "docs/connect-local-mcp-clients.md",
  "docs/install-plugins.md",
  "docs/install-claude-desktop-bundle.md",
  "docs/install-docker.md",
  "docs/connect-chatgpt-with-secure-mcp-tunnel.md",
  "docs/tracked-changes.md",
  "docs/project-workflows.md",
  "docs/related-projects.md",
  "docs/privacy-policy.md",
  "docs/terms-of-use.md",
];

// Copied from docs/assets/ to the site's assets/ folder.
export const publishedImageNames = ["demo.gif", "demo.png", "social-preview.png"];
