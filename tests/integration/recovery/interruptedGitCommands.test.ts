import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { runMarkedRebase } from "../../../src/overleaf/clone/interruptedRebase.js";
import { FakeOverleafRemote } from "../fakeOverleafRemote.js";
import { McpStdioClient } from "../mcpStdioClient.js";

const execFileAsync = promisify(execFile);
let remote: FakeOverleafRemote;
let client: McpStdioClient | undefined;
const cloneDirectory = () => join(remote.workspaceDirectory, remote.projectId);
const git = (...args: string[]) => execFileAsync("git", args, { cwd: cloneDirectory() });

beforeEach(async () => {
  remote = await FakeOverleafRemote.create();
  await remote.collaboratorPushes("main.tex", "Draft.\n", "Initial draft");
});

afterEach(async () => {
  await client?.stop();
  client = undefined;
  remote.cleanUp();
});

describe("a server stopped in the middle of a rebase", () => {
  async function stopInTheMiddleOfARebase(): Promise<never> {
    await git("rebase", "origin/main").catch(() => undefined);
    throw new Error("The server is stopped here.");
  }

  /** A commit of ours and one of a co-author's on the same line, with the rebase between them stopped. */
  async function commitThatConflicts(): Promise<void> {
    client = await McpStdioClient.start(remote.environment());
    await client.call("edit_file", { action: "write", path: "main.tex", content: "Our paragraph.\n" });
    await remote.collaboratorPushes("main.tex", "Their paragraph.\n", "Rewrite the draft");
    const { result } = await client.callRaw("push_changes", { commitMessage: "Our paragraph" });
    expect(result?.content?.[0]?.text).toContain("Push refused");
    await client.stop();
    client = undefined;
  }

  it("is cleaned up after, and the unpublished commit is still there", async () => {
    await commitThatConflicts();
    await expect(runMarkedRebase(cloneDirectory(), stopInTheMiddleOfARebase)).rejects.toThrow("stopped here");
    expect(existsSync(join(cloneDirectory(), ".git", "rebase-merge"))).toBe(true);

    client = await McpStdioClient.start(remote.environment());
    expect(await client.call("read_project", { view: "changes" })).toContain("+Our paragraph.");
    expect(existsSync(join(cloneDirectory(), ".git", "rebase-merge"))).toBe(false);
  });

  it("does not touch a rebase a person is working through, and says how to go on", async () => {
    await commitThatConflicts();
    await git("rebase", "origin/main").catch(() => undefined);
    await writeFile(join(cloneDirectory(), "main.tex"), "Both paragraphs.\n");

    client = await McpStdioClient.start(remote.environment());
    const { result } = await client.callRaw("read_project", { view: "changes" });
    expect(result?.isError).toBe(true);
    expect(result?.content?.[0]?.text).toContain("in the middle of a rebase");
    expect(result?.content?.[0]?.text).toContain("git rebase --continue");
    expect(result?.content?.[0]?.text).not.toContain("elete the directory");
    await git("add", "main.tex");
    await git("-c", "core.editor=true", "rebase", "--continue");
    await client.call("push_changes", { commitMessage: "Unused" });
    expect(await remote.readPublishedFile("main.tex")).toBe("Both paragraphs.\n");
  });
});

describe("a first clone that did not finish", () => {
  it("is replaced when it holds no commit", async () => {
    await mkdir(cloneDirectory(), { recursive: true });
    await git("init", "--initial-branch=main");
    await git("remote", "add", "origin", remote.bareRepositoryDirectory);
    client = await McpStdioClient.start(remote.environment());
    expect(await client.call("read_file", { path: "main.tex" })).toBe("Draft.\n");
  });

  it("is never built in the project's own place, and what is left of it is cleared", async () => {
    const unfinishedClones = join(remote.workspaceDirectory, ".cloning");
    await mkdir(join(unfinishedClones, `${remote.projectId}-1-1`, ".git"), { recursive: true });
    client = await McpStdioClient.start(remote.environment());
    expect(await client.call("read_file", { path: "main.tex" })).toBe("Draft.\n");
    expect(await readdir(unfinishedClones)).toEqual([]);
  });

  it("does not replace a folder that holds files", async () => {
    await mkdir(cloneDirectory(), { recursive: true });
    await writeFile(join(cloneDirectory(), "thesis.tex"), "Mine.\n");
    client = await McpStdioClient.start(remote.environment());
    const { result } = await client.callRaw("read_file", { path: "main.tex" });
    expect(result?.isError).toBe(true);
    expect(result?.content?.[0]?.text).toContain("it is not empty");
    expect(await readdir(cloneDirectory())).toEqual(["thesis.tex"]);
  });

  it("gets a commit author if it stopped before one was set", async () => {
    await mkdir(remote.workspaceDirectory, { recursive: true });
    await execFileAsync("git", ["clone", remote.bareRepositoryDirectory, cloneDirectory()]);
    const globalConfiguration = join(remote.rootDirectory, "gitconfig");
    await writeFile(globalConfiguration, "[user]\n\tuseConfigOnly = true\n");
    client = await McpStdioClient.start({ ...remote.environment(), GIT_CONFIG_GLOBAL: globalConfiguration });
    await client.call("edit_file", { action: "append", path: "main.tex", content: "More.\n" });
    expect(await client.call("push_changes", { commitMessage: "Add a line" })).toContain("Pushed");
  });
});

it("clones and pushes whatever name and line ends the user's Git gives new clones", async () => {
  const globalConfiguration = join(remote.rootDirectory, "gitconfig");
  await writeFile(
    globalConfiguration,
    "[clone]\n\tdefaultRemoteName = upstream\n[core]\n\tautocrlf = true\n[push]\n\tgpgSign = true\n",
  );
  client = await McpStdioClient.start({ ...remote.environment(), GIT_CONFIG_GLOBAL: globalConfiguration });
  await remote.collaboratorPushes("main.tex", "One.\nTwo.\n", "Two lines");
  await client.call("edit_file", {
    action: "replace_text",
    path: "main.tex",
    findText: "One.\nTwo.",
    replaceWith: "One.\nTwo.\nThree.",
  });
  expect(await client.call("push_changes", { commitMessage: "Add a line" })).toContain("Pushed");
  expect(await remote.readPublishedFile("main.tex")).toBe("One.\nTwo.\nThree.\n");
});
