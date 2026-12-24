import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { temporaryDiskIgnoresCase } from "../../support/temporaryDiskIgnoresCase.js";
import { FakeOverleafRemote } from "../fakeOverleafRemote.js";
import { McpStdioClient } from "../mcpStdioClient.js";

const execFileAsync = promisify(execFile);

type Git = (...args: string[]) => Promise<{ stdout: string }>;

async function commitThroughIndex(remote: FakeOverleafRemote, change: (git: Git) => Promise<unknown>) {
  const git: Git = (...args) => execFileAsync("git", args, { cwd: remote.collaboratorDirectory });
  await change(git);
  await git("commit", "-m", "Change the index only");
  await git("push", "origin", "main");
}

/** Commits a file under a name this disk cannot hold beside the other one. */
const publishThroughIndex = (remote: FakeOverleafRemote, path: string, sourcePath: string) =>
  commitThroughIndex(remote, async (git) => {
    const blob = (await git("rev-parse", `HEAD:${sourcePath}`)).stdout.trim();
    const entry = `100644,${blob},${path}`;
    await git("-c", "core.ignorecase=false", "update-index", "--add", "--cacheinfo", entry);
  });

const removeThroughIndex = (remote: FakeOverleafRemote, path: string) =>
  commitThroughIndex(remote, (git) => git("update-index", "--force-remove", path));

describe.runIf(temporaryDiskIgnoresCase())("two project files whose names differ only in case", () => {
  let remote: FakeOverleafRemote;
  let client: McpStdioClient;

  beforeEach(async () => {
    remote = await FakeOverleafRemote.create();
    await remote.collaboratorPushes("main.tex", "Draft.\n", "Initial draft");
    await remote.collaboratorPushes("figure1.csv", "lower\n", "Add data");
    await publishThroughIndex(remote, "Figure1.csv", "main.tex");
    client = await McpStdioClient.start(remote.environment());
  });

  afterEach(async () => {
    await client.stop();
    remote.cleanUp();
  });

  it.each([
    ["edit_file", { action: "append", path: "main.tex", content: "More.\n" }],
    ["manage_files", { action: "delete", path: "figure1.csv" }],
    ["push_changes", { commitMessage: "Publish" }],
  ])("are both kept when %s is called, and the reply names them", async (tool, input) => {
    const { result } = await client.callRaw(tool, input);
    expect(result?.isError).toBe(true);
    expect(result?.content?.[0]?.text).toContain("Figure1.csv and figure1.csv are two files in this project");
    expect(await remote.readPublishedFile("Figure1.csv")).toBe("Draft.\n");
    expect(await remote.readPublishedFile("figure1.csv")).toBe("lower\n");
  });

  it("can be read, and the project edited again once one of them is gone from Overleaf", async () => {
    expect(await client.call("read_file", { path: "main.tex" })).toBe("Draft.\n");
    await removeThroughIndex(remote, "Figure1.csv");
    await client.call("manage_files", { action: "discard_local_changes" });
    await publishAnEditOfTheDraft();
    expect(await remote.readPublishedFile("figure1.csv")).toBe("lower\n");
  });

  it("do not take each other along when a co-author removes one after the project was opened", async () => {
    await removeThroughIndex(remote, "Figure1.csv");
    await publishThroughIndex(remote, "Figure1.csv", "figure1.csv");
    await client.call("read_file", { path: "main.tex" });
    await removeThroughIndex(remote, "Figure1.csv");
    await client.callRaw("edit_file", { action: "append", path: "main.tex", content: "More.\n" });
    await client.callRaw("push_changes", { commitMessage: "Publish" });
    expect(await remote.readPublishedFile("figure1.csv")).toBe("lower\n");
    await client.call("manage_files", { action: "discard_local_changes" });
    await publishAnEditOfTheDraft();
    expect(await remote.readPublishedFile("figure1.csv")).toBe("lower\n");
  });

  async function publishAnEditOfTheDraft(): Promise<void> {
    await client.call("edit_file", { action: "append", path: "main.tex", content: "More.\n" });
    await client.call("push_changes", { commitMessage: "Add a line" });
    expect(await remote.readPublishedFile("main.tex")).toBe("Draft.\nMore.\n");
  }
});
