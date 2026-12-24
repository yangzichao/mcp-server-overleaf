import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FakeOverleafRemote } from "../fakeOverleafRemote.js";
import { McpStdioClient } from "../mcpStdioClient.js";

let remote: FakeOverleafRemote;
let client: McpStdioClient;
const clonePath = (path: string) => join(remote.workspaceDirectory, remote.projectId, path);

beforeEach(async () => {
  remote = await FakeOverleafRemote.create();
  await remote.collaboratorPushes("main.tex", "Draft.\n", "Initial draft");
  await remote.collaboratorPushes(".gitignore", "*.pdf\n", "Ignore PDFs");
  client = await McpStdioClient.start(remote.environment());
});

afterEach(async () => {
  await client.stop();
  remote.cleanUp();
});

async function refusal(tool: string, input: Record<string, unknown>): Promise<string> {
  const { result } = await client.callRaw(tool, input);
  expect(result?.isError).toBe(true);
  return result?.content?.[0]?.text ?? "";
}

describe("a file a push would leave out", () => {
  it("is not written, and the reply names the rule", async () => {
    const written = await refusal("edit_file", { action: "write", path: "data/results.out", content: "1\n" });
    expect(written).toContain("Git ignores data/results.out (this server never publishes *.out");
    expect(written).toContain("Nothing was written.");

    const uploaded = await refusal("manage_files", {
      action: "upload",
      path: "figure.pdf",
      contentBase64: "JVBERg==",
    });
    expect(uploaded).toContain("Git ignores figure.pdf (rule *.pdf in .gitignore)");
    expect(existsSync(clonePath("figure.pdf"))).toBe(false);
  });

  it("is left out of a copied folder by name, and the rest is copied", async () => {
    const folder = join(remote.rootDirectory, "results");
    await mkdir(folder);
    for (const name of ["table.csv", "plot.pdf", "run.log"]) await writeFile(join(folder, name), "1\n");

    const reply = await client.call("manage_files", {
      action: "upload_folder",
      path: "results",
      sourcePath: folder,
    });
    expect(reply).toContain("Copied 1 file");
    expect(reply).toContain("Left out 2 entries: plot.pdf (ignored by Git), run.log (ignored by Git).");

    const everyFileIgnored = await refusal("manage_files", {
      action: "upload_folder",
      path: "results.pdf",
      sourcePath: folder,
    });
    expect(everyFileIgnored).toContain("Git ignores every file");
  });

  it("is not restored from an earlier revision", async () => {
    await remote.collaboratorPushes("notes.txt", "Notes.\n", "Add notes");
    const revision = await remote.publishedHeadHash();
    await remote.collaboratorDeletes("notes.txt", "Remove notes");
    await remote.collaboratorPushes(".gitignore", "notes.txt\n", "Ignore notes");
    const reply = await refusal("manage_files", { action: "restore", path: "notes.txt", revision });
    expect(reply).toContain("Git ignores notes.txt");
    expect(reply).toContain("Nothing was restored.");
  });

  it("can still be edited where the project already tracks it", async () => {
    await remote.collaboratorPushes(".gitignore", "main.tex\n", "Ignore a tracked file");
    await client.call("edit_file", { action: "append", path: "main.tex", content: "More.\n" });
    await client.call("push_changes", { commitMessage: "Add a line" });
    expect(await remote.readPublishedFile("main.tex")).toBe("Draft.\nMore.\n");
  });
});

it("publishes a figure although the user's own Git ignores PDFs everywhere", async () => {
  await remote.collaboratorDeletes(".gitignore", "Stop ignoring PDFs");
  await client.stop();
  const ignoreFile = join(remote.rootDirectory, "ignored-everywhere");
  await writeFile(ignoreFile, "*.pdf\n");
  const globalConfiguration = join(remote.rootDirectory, "gitconfig");
  await writeFile(globalConfiguration, `[core]\n\texcludesFile = ${ignoreFile}\n`);
  client = await McpStdioClient.start({ ...remote.environment(), GIT_CONFIG_GLOBAL: globalConfiguration });
  await client.call("manage_files", { action: "upload", path: "figure.pdf", contentBase64: "JVBERg==" });
  await client.call("push_changes", { commitMessage: "Add a figure" });
  expect(await remote.listPublishedFiles()).toContain("figure.pdf");
});

it("never publishes the PDF a local compile writes beside an EPS figure", async () => {
  await client.call("edit_file", { action: "append", path: "main.tex", content: "More.\n" });
  await writeFile(clonePath("plot-eps-converted-to.pdf"), "%PDF");
  await remote.collaboratorDeletes(".gitignore", "Stop ignoring PDFs");
  await client.call("push_changes", { commitMessage: "Add a line" });
  expect(await remote.listPublishedFiles()).toEqual(["main.tex"]);
});
