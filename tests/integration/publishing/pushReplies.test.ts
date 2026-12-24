import { chmod, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FakeOverleafRemote } from "../fakeOverleafRemote.js";
import { McpStdioClient } from "../mcpStdioClient.js";

let remote: FakeOverleafRemote;
let client: McpStdioClient | undefined;

beforeEach(async () => {
  remote = await FakeOverleafRemote.create();
  await remote.collaboratorPushes("main.tex", "Draft.\n", "Initial draft");
});

afterEach(async () => {
  await client?.stop();
  remote.cleanUp();
});

async function editWith(environment: NodeJS.ProcessEnv = {}): Promise<McpStdioClient> {
  client = await McpStdioClient.start({ ...remote.environment(), ...environment });
  await client.call("edit_file", { action: "append", path: "main.tex", content: "More.\n" });
  return client;
}

/** Runs in the bare repository, in place of Overleaf, while a push is being received. */
async function installRemoteHook(name: string, body: string): Promise<void> {
  const hook = join(remote.bareRepositoryDirectory, "hooks", name);
  await writeFile(hook, `#!/bin/sh\n${body}\n`);
  await chmod(hook, 0o755);
}

describe("what push_changes answers", () => {
  it.each([
    ["GIT_EXTERNAL_DIFF", { GIT_EXTERNAL_DIFF: "/nonexistent/difft" }],
    [
      "diff.external",
      { GIT_CONFIG_COUNT: "1", GIT_CONFIG_KEY_0: "diff.external", GIT_CONFIG_VALUE_0: "/nonexistent/difft" },
    ],
  ])("reports a push that arrived as pushed, with the user's %s set", async (_name, environment) => {
    const editor = await editWith(environment);
    const reply = await editor.call("push_changes", { commitMessage: "Add a line" });
    expect(reply).toContain("Pushed to Overleaf");
    expect(reply).toContain("+More.");
    expect(await remote.readPublishedFile("main.tex")).toBe("Draft.\nMore.\n");
  });

  it("reports a push that arrived as pushed when Overleaf goes away right after it", async () => {
    const editor = await editWith();
    await installRemoteHook("post-receive", `mv "$PWD" "$PWD.gone"`);
    expect(await editor.call("push_changes", { commitMessage: "Add a line" })).toContain(
      "Pushed to Overleaf",
    );
  });

  it("says that it does not know when the push failed and Overleaf cannot be asked", async () => {
    const editor = await editWith();
    await installRemoteHook("pre-receive", `mv "$PWD" "$PWD.gone"; exit 1`);
    const { result } = await editor.callRaw("push_changes", { commitMessage: "Add a line" });
    expect(result?.isError).toBe(true);
    expect(result?.content?.[0]?.text).toContain("it is not known whether the changes arrived");
    expect(await editor.call("read_project", { view: "changes" })).toContain("+More.");
  });
});

it("edits and pushes the project when it was started inside another repository's Git hook", async () => {
  const otherRepository = remote.collaboratorDirectory;
  const editor = await editWith({
    GIT_DIR: join(otherRepository, ".git"),
    GIT_WORK_TREE: otherRepository,
    GIT_INDEX_FILE: join(otherRepository, ".git", "index"),
  });
  const reply = await editor.call("push_changes", { commitMessage: "Add a line" });
  expect(reply).toContain("+More.");
  // The other repository would have taken the commit and refused the co-author's next one.
  await remote.collaboratorPushes("notes.txt", "Notes.\n", "Add notes").catch(() => undefined);
  expect(await remote.readPublishedFile("main.tex")).toBe("Draft.\nMore.\n");
});
