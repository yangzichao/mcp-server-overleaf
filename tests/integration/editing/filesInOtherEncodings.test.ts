import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FakeOverleafRemote } from "../fakeOverleafRemote.js";
import { McpStdioClient } from "../mcpStdioClient.js";

let remote: FakeOverleafRemote;
let client: McpStdioClient;

beforeEach(async () => {
  remote = await FakeOverleafRemote.create();
});

afterEach(async () => {
  await client.stop();
  remote.cleanUp();
});

describe("a Latin-1 file", () => {
  const latin1 = Buffer.from("\\section{Caf\u00e9}\nA typo hree.\n", "latin1");

  beforeEach(async () => {
    await remote.collaboratorPushes("main.tex", latin1, "Initial draft");
    client = await McpStdioClient.start(remote.environment());
  });

  it.each([
    { action: "replace_text", findText: "hree", replaceWith: "here" },
    { action: "replace_section", sectionTitle: "Caf", content: "\\section{Coffee}\n" },
    { action: "append", content: "The end.\n" },
    { action: "write", content: "\\section{Caf\uFFFD}\nA typo here.\n" },
  ])("keeps its accented letters: $action is refused", async (edit) => {
    const { result } = await client.callRaw("edit_file", { path: "main.tex", ...edit });
    expect(result?.isError).toBe(true);
    expect(result?.content?.[0]?.text).toContain("main.tex is not UTF-8 text");
    expect(await client.call("read_project", { view: "changes" })).toBe("No local changes pending.");
  });

  it("can be replaced whole with UTF-8 text", async () => {
    await client.call("edit_file", { action: "write", path: "main.tex", content: "\\section{Caf\u00e9}\n" });
    await client.call("push_changes", { commitMessage: "Convert to UTF-8" });
    expect(await remote.readPublishedFile("main.tex")).toBe("\\section{Caf\u00e9}\n");
  });
});

describe("a file with Windows line ends", () => {
  beforeEach(async () => {
    const lines = ["\\section{One}", "First.", "Second.", "\\section{Two}", "Third."];
    await remote.collaboratorPushes("main.tex", lines.join("\r\n"), "Initial draft");
    client = await McpStdioClient.start(remote.environment());
  });

  it("is found across lines, and every edit keeps its line ends", async () => {
    const edits = [
      { action: "replace_text", findText: "First.\nSecond.", replaceWith: "First.\nBetween.\nSecond." },
      { action: "replace_section", sectionTitle: "Two", content: "\\section{Two}\nFourth." },
      { action: "append", content: "Fifth.\n" },
    ];
    for (const edit of edits) await client.call("edit_file", { path: "main.tex", ...edit });
    await client.call("push_changes", { commitMessage: "Edit" });
    expect(await remote.readPublishedFile("main.tex")).toBe(
      "\\section{One}\r\nFirst.\r\nBetween.\r\nSecond.\r\n\\section{Two}\r\nFourth.\r\nFifth.\r\n",
    );
  });
});
