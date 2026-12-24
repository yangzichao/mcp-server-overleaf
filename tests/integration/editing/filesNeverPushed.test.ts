import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FakeOverleafRemote } from "../fakeOverleafRemote.js";
import { McpStdioClient } from "../mcpStdioClient.js";

let remote: FakeOverleafRemote;
let client: McpStdioClient;

beforeEach(async () => {
  remote = await FakeOverleafRemote.create();
  await remote.collaboratorPushes("sections/intro.tex", "Intro.\n", "Initial draft");
  client = await McpStdioClient.start(remote.environment());
});

afterEach(async () => {
  await client.stop();
  remote.cleanUp();
});

describe("deleting what was never pushed", () => {
  it("does not promise that Overleaf still has the file", async () => {
    await client.call("edit_file", { action: "write", path: "draft.tex", content: "Draft.\n" });
    const reply = await client.call("manage_files", { action: "delete", path: "draft.tex" });
    expect(reply).toContain("It was never pushed to Overleaf, so no copy is left");
    expect(reply).not.toContain("still in Overleaf");
  });

  it("names the files of a folder that are gone, and says the rest is in Overleaf", async () => {
    await client.call("edit_file", { action: "write", path: "sections/new.tex", content: "New.\n" });
    const reply = await client.call("manage_files", { action: "delete", path: "sections" });
    expect(reply).toContain("sections/new.tex was never pushed to Overleaf, so no copy is left.");
    expect(reply).toContain("The rest is still in Overleaf.");
  });
});

it("counts every file of a new folder when local changes are discarded", async () => {
  const folder = join(remote.rootDirectory, "data");
  await mkdir(folder);
  for (const name of ["a.csv", "b.csv", "c.csv"]) await writeFile(join(folder, name), "1\n");
  await client.call("manage_files", { action: "upload_folder", path: "data", sourcePath: folder });
  expect(await client.call("manage_files", { action: "discard_local_changes" })).toContain(
    "Discarded local changes to 3 file(s)",
  );
});

it("does not restore a file over a folder that has its name now", async () => {
  await remote.collaboratorPushes("notes", "Notes.\n", "Add notes");
  const revision = await remote.publishedHeadHash();
  await remote.collaboratorDeletes("notes", "Remove notes");
  await remote.collaboratorPushes("notes/today.tex", "Today.\n", "Make it a folder");
  const { result } = await client.callRaw("manage_files", { action: "restore", path: "notes", revision });
  expect(result?.isError).toBe(true);
  expect(result?.content?.[0]?.text).toContain("notes is a folder, not a file.");
  expect(await client.call("read_file", { path: "notes/today.tex" })).toBe("Today.\n");
});
