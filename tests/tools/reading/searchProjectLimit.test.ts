import { describe, expect, it } from "vitest";

import { searchAndDescribeMatches } from "../../../src/tools/reading/searchProjectArguments.js";

const paperWithLines = (count: number) => ({
  trackedFiles: ["main.tex"],
  readTextFile: () => Promise.resolve(Array.from({ length: count }, (_, line) => `word ${line}`).join("\n")),
});

describe.each([false, true])("a search with isRegularExpression %s", (isRegularExpression) => {
  const search = (lineCount: number, maximumMatches?: number) =>
    searchAndDescribeMatches(
      { query: "word", isRegularExpression, ...(maximumMatches ? { maximumMatches } : {}) },
      paperWithLines(lineCount),
    );

  it("says when it stopped before the last match", async () => {
    const reply = await search(4, 3);
    expect(reply).toBe(
      "main.tex:1: word 0\nmain.tex:2: word 1\nmain.tex:3: word 2\n\n" +
        "Stopped after 3 matches; there are more. Raise maximumMatches, up to 500, or make the query narrower.",
    );
  });

  it("says nothing when the limit is exactly the number of matches", async () => {
    expect(await search(3, 3)).not.toContain("Stopped");
  });

  it("applies the default limit of 100", async () => {
    expect(await search(100)).not.toContain("Stopped");
    expect(await search(101)).toContain("Stopped after 100 matches; there are more.");
  });

  it("does not suggest raising a limit that is already the largest", async () => {
    expect(await search(501, 500)).toContain("Stopped after 500 matches; there are more. Make the query");
  });
});
