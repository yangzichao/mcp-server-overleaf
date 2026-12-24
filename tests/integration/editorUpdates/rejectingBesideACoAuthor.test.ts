import { describe, expect, it } from "vitest";

import { PAPER, useEditorTestHarness } from "../support/editorTestHarness.js";

describe("rejecting a suggested deletion while a co-author types", () => {
  const harness = useEditorTestHarness();

  it("puts the text back once and leaves nothing pending", async () => {
    const position = harness.offsetOf(harness.mainDocumentId, "world");
    harness.editor.collaboratorSuggests(harness.mainDocumentId, [{ p: position, d: "world" }]);
    const client = await harness.startClient();
    harness.editor.interruptNextUpdateWith = {
      kind: "collaborator-types-first",
      position: 0,
      text: "% draft\n",
    };

    const answer = await client.call("manage_tracked_changes", {
      action: "reject",
      path: "main.tex",
      all: true,
    });

    expect(answer).toContain("Rejected 1 suggestion in main.tex");
    expect(harness.editor.documentText(harness.mainDocumentId)).toBe(`% draft\n${PAPER}`);
    expect(harness.editor.trackedChanges(harness.mainDocumentId)).toHaveLength(0);
  });
});
