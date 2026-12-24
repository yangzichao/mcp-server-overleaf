import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { FakeOverleafRemote } from "../fakeOverleafRemote.js";
import { McpStdioClient } from "../mcpStdioClient.js";
import { responseText } from "../support/mcpProtocol.js";

/**
 * An argument the server does not know used to be dropped without a word, so a call that said
 * `projectName` instead of `project` edited and published the default project.
 */

const PAPER = "\\documentclass{article}\n\\begin{document}\nHello.\n\\end{document}\n";

let remote: FakeOverleafRemote;
let client: McpStdioClient;

beforeAll(async () => {
  remote = await FakeOverleafRemote.create();
  await remote.collaboratorPushes("main.tex", PAPER, "Initial draft");
  client = await McpStdioClient.start(remote.environment());
});

afterAll(async () => {
  await client.stop();
  remote.cleanUp();
});

describe("arguments a tool does not have", () => {
  it.each([
    [
      "edit_file",
      { action: "write", path: "main.tex", content: "Meant for the thesis", projectName: "thesis" },
      "projectName",
    ],
    [
      "edit_file",
      { action: "write", path: "main.tex", content: "x", expected_revision: "0000000" },
      "expected_revision",
    ],
    ["push_changes", { commitMessage: "Update the thesis", project_id: "thesis" }, "project_id"],
    ["read_file", { path: "main.tex", start_line: 3 }, "start_line"],
  ])("%s refuses them, names them, and changes nothing", async (tool, argumentsValue, unknownArgument) => {
    const response = await client.callRaw(tool, argumentsValue);
    const reply = `${responseText(response)}${JSON.stringify(response.error ?? "")}`;

    expect(response.result?.isError === true || response.error !== undefined).toBe(true);
    expect(reply).toContain(
      `This tool has no argument called ${unknownArgument}. Its arguments are project, `,
    );
    expect(await client.call("read_project", { view: "changes" })).toBe("No local changes pending.");
    expect(await remote.readPublishedFile("main.tex")).toBe(PAPER);
  });

  it("are ruled out by the schema of every tool", async () => {
    for (const tool of await client.listTools()) {
      expect(tool.inputSchema, tool.name).toHaveProperty("additionalProperties", false);
    }
  });
});
