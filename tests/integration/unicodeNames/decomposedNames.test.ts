import { execFile } from "node:child_process";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FakeOverleafRemote } from "../fakeOverleafRemote.js";
import { McpStdioClient } from "../mcpStdioClient.js";

const execFileAsync = promisify(execFile);
/** The same name to a reader: é as one character, and as e followed by an accent. */
const COMPOSED = "r\u00e9sum\u00e9.tex";
const DECOMPOSED = "re\u0301sume\u0301.tex";

let remote: FakeOverleafRemote;
let client: McpStdioClient;

async function publishDecomposedName(): Promise<void> {
  const git = (...args: string[]) =>
    execFileAsync("git", ["-c", "core.precomposeunicode=false", ...args], {
      cwd: remote.collaboratorDirectory,
    });
  const { stdout: blob } = await git("rev-parse", "HEAD:main.tex");
  await git("update-index", "--add", "--cacheinfo", `100644,${blob.trim()},${DECOMPOSED}`);
  await git("commit", "-m", "Add a name with separate accents");
  await git("push", "origin", "main");
}

async function publishedNames(): Promise<string[]> {
  const { stdout } = await execFileAsync("git", ["ls-tree", "-r", "-z", "--name-only", "main"], {
    cwd: remote.bareRepositoryDirectory,
  });
  return stdout.split("\0").filter(Boolean);
}

beforeEach(async () => {
  remote = await FakeOverleafRemote.create();
  await remote.collaboratorPushes("main.tex", "Draft.\n", "Initial draft");
});

afterEach(async () => {
  await client.stop();
  remote.cleanUp();
});

describe("a project file whose name has its accents as separate characters", () => {
  beforeEach(async () => {
    await publishDecomposedName();
    client = await McpStdioClient.start(remote.environment());
  });

  it("is published once, under its own name, when another file is edited", async () => {
    await client.call("edit_file", { action: "append", path: "main.tex", content: "More.\n" });
    expect(await client.call("read_project", { view: "status" })).toContain("not yet committed: 1");
    await client.call("push_changes", { commitMessage: "Add a line" });
    expect(await publishedNames()).toEqual(["main.tex", DECOMPOSED]);
  });

  it("is the file a client means by the same name composed", async () => {
    await client.call("edit_file", { action: "append", path: COMPOSED, content: "More.\n" });
    await client.call("push_changes", { commitMessage: "Add a line" });
    expect(await publishedNames()).toEqual(["main.tex", DECOMPOSED]);
    expect(await client.call("read_file", { path: COMPOSED })).toBe("Draft.\nMore.\n");
    expect(await client.call("read_history", { view: "commits", path: COMPOSED })).toContain("Add a line");
  });

  it("is still in Overleaf after local changes are discarded and something else is pushed", async () => {
    await client.call("edit_file", { action: "append", path: "main.tex", content: "Unwanted.\n" });
    await client.call("manage_files", { action: "discard_local_changes" });
    await client.call("edit_file", { action: "append", path: "main.tex", content: "More.\n" });
    await client.call("push_changes", { commitMessage: "Add a line" });
    expect(await publishedNames()).toEqual(["main.tex", DECOMPOSED]);
  });
});

describe.runIf(process.platform === "darwin")("a file dropped into the clone from the Finder", () => {
  it("is published composed, and stays one file when a co-author adds a decomposed name", async () => {
    client = await McpStdioClient.start(remote.environment());
    await client.call("read_file", { path: "main.tex" });
    await writeFile(join(remote.workspaceDirectory, remote.projectId, "e\u0301t\u0301e.csv"), "1\n");
    await client.call("push_changes", { commitMessage: "Add data" });
    const dataFile = "e\u0301t\u0301e.csv".normalize("NFC");
    expect(await publishedNames()).toContain(dataFile);

    await execFileAsync("git", ["pull", "--quiet"], { cwd: remote.collaboratorDirectory });
    await publishDecomposedName();
    expect(await client.call("read_project", { view: "status" })).toContain("not yet committed: 0");
    await client.call("edit_file", { action: "append", path: "main.tex", content: "More.\n" });
    await client.call("push_changes", { commitMessage: "Add a line" });
    expect((await publishedNames()).sort()).toEqual(["main.tex", DECOMPOSED, dataFile].sort());
  });
});
