import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { writeFakeExecutable } from "../../support/fakeExecutable.js";
import { FakeOverleafRemote } from "../fakeOverleafRemote.js";
import { runSetup } from "./runSetup.js";

const OTHER_PROJECT_ID = "65b2c3d4e5f6a7b8c9d0e1f2";

let remote: FakeOverleafRemote;
let home: string;
let configurationPath: string;
let cursorPath: string;

beforeEach(async () => {
  remote = await FakeOverleafRemote.create();
  home = mkdtempSync(join(tmpdir(), "overleaf-mcp-setup-home-"));
  configurationPath = join(home, ".config", "overleaf-mcp", "projects.json");
  cursorPath = join(home, ".cursor", "mcp.json");
  mkdirSync(join(home, ".cursor"), { recursive: true });
  mkdirSync(join(home, ".config", "overleaf-mcp"), { recursive: true });
});

afterEach(() => {
  remote.cleanUp();
  rmSync(home, { recursive: true, force: true });
});

const setup = (args: readonly string[], environment: NodeJS.ProcessEnv = {}) =>
  runSetup(["--token-stdin", ...args], {
    configurationHome: join(home, ".config"),
    gitBaseUrl: remote.gitBaseUrl,
    token: "olp_new",
    environment: { HOME: home, USERPROFILE: home, ...environment },
  });
const readJson = (path: string) => JSON.parse(readFileSync(path, "utf8"));

describe("the projects file", () => {
  it("gains a project without renaming, dropping or demoting the ones it has", async () => {
    writeFileSync(
      configurationPath,
      JSON.stringify({ projects: { paper: { projectId: OTHER_PROJECT_ID, gitToken: "olp_other" } } }),
    );
    const run = await setup(["--project", remote.projectId, "--clients", "none"]);

    expect(run.stderr).toBe("");
    expect(run.exitCode).toBe(0);
    expect(run.stdout).toContain('A request that names no project uses "paper".');
    expect(readJson(configurationPath)).toEqual({
      defaultProject: "paper",
      projects: {
        paper: { projectId: OTHER_PROJECT_ID, gitToken: "olp_other" },
        paper2: { projectId: remote.projectId, gitToken: "olp_new" },
      },
    });
  });

  it.each(['{ "projects": { // mine\n } }', '{ "projects": { "paper": { "projectId": "short" } } }'])(
    "is left alone when setup cannot extend it: %s",
    async (contents) => {
      writeFileSync(configurationPath, contents);
      const run = await setup(["--project", remote.projectId, "--clients", "none"]);

      expect(run.exitCode).toBe(1);
      expect(run.stderr).toContain("so it was left as it is.");
      expect(readFileSync(configurationPath, "utf8")).toBe(contents);
    },
  );

  it.skipIf(process.platform === "win32")("and its backup become readable by this user alone", async () => {
    writeFileSync(
      configurationPath,
      JSON.stringify({ projects: { paper: { projectId: remote.projectId, gitToken: "olp_old" } } }),
    );
    chmodSync(configurationPath, 0o644);
    await setup(["--project", remote.projectId, "--clients", "none"]);

    for (const path of [configurationPath, `${configurationPath}.previous`]) {
      expect(statSync(path).mode & 0o777, path).toBe(0o600);
    }
  });

  it("keeps the older backup when setup runs again with the same answers", async () => {
    writeFileSync(
      configurationPath,
      JSON.stringify({ projects: { paper: { projectId: remote.projectId, gitToken: "olp_old" } } }),
    );
    await setup(["--project", remote.projectId, "--clients", "none"]);
    await setup(["--project", remote.projectId, "--clients", "none"]);

    expect(readFileSync(`${configurationPath}.previous`, "utf8")).toContain("olp_old");
  });
});

describe("a client configured through a JSON file", () => {
  it("keeps every other server and setting", async () => {
    writeFileSync(
      cursorPath,
      `\uFEFF${JSON.stringify({ mcpServers: { github: { command: "gh" } }, theme: "dark" })}`,
    );
    const run = await setup(["--project", remote.projectId, "--clients", "cursor"]);

    expect(run.exitCode).toBe(0);
    const configuration = readJson(cursorPath);
    expect(configuration.theme).toBe("dark");
    expect(configuration.mcpServers.github).toEqual({ command: "gh" });
    expect(configuration.mcpServers.overleaf.args).toContain("--stdio");
    expect(configuration.mcpServers.overleaf).not.toHaveProperty("env");
  });

  it("is left alone when its file holds comments, and setup prints the entry to add", async () => {
    const contents = '{\n  // my servers\n  "mcpServers": { "github": { "command": "gh" } }\n}\n';
    writeFileSync(cursorPath, contents);
    const run = await setup(["--project", remote.projectId, "--clients", "cursor"]);

    expect(run.exitCode).toBe(1);
    expect(run.stderr).toContain(`${cursorPath} is not plain JSON`);
    expect(run.stderr).toContain('"mcpServers"');
    expect(readFileSync(cursorPath, "utf8")).toBe(contents);
    expect(existsSync(configurationPath)).toBe(true);
  });

  it("keeps a registration it cannot ask about, and says how to replace it", async () => {
    const contents = JSON.stringify({ mcpServers: { overleaf: { command: "mine" } } });
    writeFileSync(cursorPath, contents);
    const run = await setup(["--project", remote.projectId, "--clients", "cursor"]);

    expect(run.exitCode).toBe(0);
    expect(run.stdout).toContain(
      'Cursor already has a server called "overleaf", which was left as it is. Pass --yes to replace it.',
    );
    expect(readFileSync(cursorPath, "utf8")).toBe(contents);
  });

  it("learns where the projects are when only this shell knows", async () => {
    const elsewhere = join(home, "elsewhere");
    await setup(["--project", remote.projectId, "--clients", "cursor"], { XDG_CONFIG_HOME: elsewhere });

    expect(readJson(cursorPath).mcpServers.overleaf.env).toEqual({
      OVERLEAF_PROJECTS_CONFIG: join(elsewhere, "overleaf-mcp", "projects.json"),
    });
  });
});

describe.skipIf(process.platform === "win32")("a client configured through its own command", () => {
  /** A claude that knows one registration, kept in a file, and refuses to add it twice. */
  async function installFakeClaude(addFailure: string): Promise<{ registrationPath: string; path: string }> {
    const directory = join(home, "bin");
    const registrationPath = join(home, "claude-registration.json");
    await writeFakeExecutable(
      directory,
      "claude",
      `
      const { existsSync, rmSync, writeFileSync } = require("node:fs");
      const registration = ${JSON.stringify(registrationPath)};
      const [, action] = process.argv.slice(2);
      const fail = (text) => { process.stderr.write(text + "\\n"); process.exit(1); };
      if (action === "get" && !existsSync(registration)) fail("No MCP server found");
      if (action === "remove") rmSync(registration);
      if (action === "add") {
        ${addFailure}
        if (existsSync(registration)) fail("MCP server overleaf already exists in user config");
        writeFileSync(registration, JSON.stringify(process.argv.slice(2)));
      }
      `,
    );
    return { registrationPath, path: `${directory}:${process.env.PATH}` };
  }

  it("has an earlier registration replaced", async () => {
    const { registrationPath, path } = await installFakeClaude("");
    writeFileSync(registrationPath, '"earlier"');
    const run = await setup(["--project", remote.projectId, "--clients", "claude-code", "--yes"], {
      PATH: path,
    });

    expect(run.stderr).toBe("");
    expect(run.exitCode).toBe(0);
    expect(readJson(registrationPath)).toContain("--stdio");
  });

  it("keeps its earlier registration when it refuses the new one", async () => {
    const { registrationPath, path } = await installFakeClaude('fail("error: unknown option --transport");');
    writeFileSync(registrationPath, '"earlier"');
    const run = await setup(["--project", remote.projectId, "--clients", "claude-code", "--yes"], {
      PATH: path,
    });

    expect(run.exitCode).toBe(1);
    expect(run.stderr).toContain(
      "Claude Code refused to register the server: error: unknown option --transport",
    );
    expect(run.stderr).toContain("To add it by hand, run:\nclaude mcp add overleaf --scope user");
    expect(readJson(registrationPath)).toBe("earlier");
  });
});
