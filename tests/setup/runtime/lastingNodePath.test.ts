import { describe, expect, it } from "vitest";

import { lastingNodePath } from "../../../src/setup/runtime/lastingNodePath.js";

const linkExists = () => true;

describe("lastingNodePath", () => {
  it.each([
    ["/opt/homebrew/Cellar/node/26.11.1/bin/node", "/opt/homebrew/opt/node/bin/node"],
    ["/usr/local/Cellar/node@24/24.4.0_1/bin/node", "/usr/local/opt/node@24/bin/node"],
  ])("replaces the Homebrew release directory %s with its link", (runningPath, linkedPath) => {
    expect(lastingNodePath(runningPath, linkExists)).toBe(linkedPath);
  });

  it("keeps a path that no upgrade deletes", () => {
    for (const path of ["/usr/local/bin/node", "/home/researcher/.nvm/versions/node/v24.4.0/bin/node"]) {
      expect(lastingNodePath(path, linkExists)).toBe(path);
    }
  });

  it("keeps the running path when Homebrew has no link", () => {
    const runningPath = "/opt/homebrew/Cellar/node/26.11.1/bin/node";
    expect(lastingNodePath(runningPath, () => false)).toBe(runningPath);
  });
});
