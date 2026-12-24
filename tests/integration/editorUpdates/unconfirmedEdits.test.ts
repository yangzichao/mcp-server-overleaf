import { describe, expect, it } from "vitest";

import { startCookieOnlyClient } from "../support/cookieOnlyClient.js";
import { PAPER, useEditorTestHarness } from "../support/editorTestHarness.js";

/** An edit sent to Overleaf's editor that did not go through, or for which nobody can tell. */

describe("edits Overleaf did not confirm", () => {
  const harness = useEditorTestHarness();

  const replacement = {
    action: "replace_text",
    path: "main.tex",
    findText: "Hello world.",
    replaceWith: "Good evening.",
  };

  it("keeps the server running when the document fails before the edit is answered", async () => {
    const client = await startCookieOnlyClient(harness);
    harness.editor.interruptNextUpdateWith = {
      kind: "document-fails-before-the-answer",
      error: "Delete component does not match",
    };
    const answer = await client.call("edit_file", replacement);
    expect(answer).toContain('Overleaf reported "Delete component does not match"');
    expect(answer).toContain("Read the document before trying again");

    expect(await client.call("read_file", { path: "main.tex" })).toContain("Hello world.");
  });

  it("reports an edit Overleaf first called applied and then threw away", async () => {
    const client = await startCookieOnlyClient(harness);
    harness.editor.interruptNextUpdateWith = {
      kind: "applied-then-thrown-away",
      error: "Update takes doc over max doc size",
    };
    const answer = await client.call("edit_file", replacement);
    expect(answer).toContain('Overleaf reported "Update takes doc over max doc size"');
    expect(answer).not.toContain("Replaced");
    expect(harness.editor.documentText(harness.mainDocumentId)).toBe(PAPER);
  });

  it("notices a thrown-away edit from the document's version when no error arrives", async () => {
    const client = await startCookieOnlyClient(harness);
    harness.editor.interruptNextUpdateWith = { kind: "applied-then-thrown-away" };
    const answer = await client.call("edit_file", replacement);
    expect(answer).toContain("did not save it, so the document is unchanged");
  });

  it("does not take a co-author's update for its own", async () => {
    const client = await startCookieOnlyClient(harness);
    harness.editor.interruptNextUpdateWith = {
      kind: "collaborator-types-first",
      position: 0,
      text: "% draft\n",
      thenFailsWith: "update is too large",
    };
    const answer = await client.call("edit_file", replacement);
    expect(answer).toContain('Overleaf reported "update is too large"');
    expect(harness.editor.documentText(harness.mainDocumentId)).toBe(`% draft\n${PAPER}`);
  });

  it("says the edit may be there when the connection is lost after sending it", async () => {
    const client = await startCookieOnlyClient(harness);
    harness.editor.interruptNextUpdateWith = { kind: "connection-lost-after-the-answer" };
    const answer = await client.call("edit_file", {
      action: "append",
      path: "main.tex",
      content: "% appendix",
    });
    expect(answer).toContain("it may be in the document");
    expect(answer).toContain("sending the same edit twice can duplicate it");
    expect(harness.editor.documentText(harness.mainDocumentId)).toContain("% appendix");
  });

  it("sends Windows line ends as the line ends Overleaf stores", async () => {
    const client = await startCookieOnlyClient(harness);
    await client.call("edit_file", { ...replacement, replaceWith: "Good\r\nevening." });
    expect(harness.editor.documentText(harness.mainDocumentId)).toBe(
      PAPER.replace("Hello world.", "Good\nevening."),
    );
    await client.call("edit_file", { ...replacement, findText: "Good\r\nevening.", replaceWith: "Bye." });
    expect(harness.editor.documentText(harness.mainDocumentId)).toBe(PAPER.replace("Hello world.", "Bye."));
  });
});
