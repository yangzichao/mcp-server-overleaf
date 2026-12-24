import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { runTexProgram, TexProgramNotFoundError } from "../../../src/workflow/texPrograms/runTexProgram.js";
import {
  waitForRecordedProcessId,
  writeFakeExecutable,
  writeHangingExecutable,
} from "../../support/fakeExecutable.js";

const TIMEOUT_MS = 5_000;

let directory: string;
beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), "overleaf-tex-program-"));
  vi.stubEnv("PATH", `${directory}:/bin:/usr/bin`);
});
afterEach(async () => {
  vi.unstubAllEnvs();
  await rm(directory, { recursive: true, force: true });
});

const run = (program: string, timeoutMs = TIMEOUT_MS) =>
  runTexProgram({ program, programArguments: [], workingDirectory: directory, timeoutMs });

async function processHasExited(processId: number): Promise<boolean> {
  const giveUpAt = Date.now() + 5_000;
  while (Date.now() < giveUpAt) {
    try {
      process.kill(processId, 0);
    } catch {
      return true;
    }
    await new Promise((carryOn) => setTimeout(carryOn, 25));
  }
  return false;
}

/** A latexmk that waits for its pdflatex, which never ends. */
async function writeLatexmkWithHangingPdflatex(): Promise<string> {
  const pdflatexProcessIdFile = join(directory, "pdflatex.pid");
  await writeHangingExecutable(directory, "pdflatex", pdflatexProcessIdFile);
  await writeFakeExecutable(
    directory,
    "latexmk",
    'require("node:child_process").spawnSync("pdflatex", { stdio: "inherit" });',
  );
  return pdflatexProcessIdFile;
}

describe("runTexProgram", () => {
  it("answers with the output and the exit code, failing or not", async () => {
    await writeFakeExecutable(
      directory,
      "latexmk",
      'process.stdout.write("é out"); process.stderr.write("err"); process.exitCode = 12;',
    );
    expect(await run("latexmk")).toEqual({ stdout: "é out", stderr: "err", exitCode: 12, timedOut: false });
  });

  it("names a program that is not installed", async () => {
    await expect(run("latexmk-is-not-installed-here")).rejects.toBeInstanceOf(TexProgramNotFoundError);
  });

  it("hides every variable that configures this server, and passes the rest on", async () => {
    vi.stubEnv("OVERLEAF_GIT_TOKEN", "olp_secret");
    vi.stubEnv("OVERLEAF_SESSION_COOKIE", "s%3Asecret");
    vi.stubEnv("OVERLEAF_MCP_HTTP_AUTH_TOKEN", "bearer-secret");
    vi.stubEnv("TEXINPUTS", "/my/styles:");
    await writeFakeExecutable(directory, "latexmk", "process.stdout.write(JSON.stringify(process.env));");

    const environment = JSON.parse((await run("latexmk")).stdout) as Record<string, string>;
    expect(Object.keys(environment).filter((name) => name.startsWith("OVERLEAF"))).toEqual([]);
    expect(environment.TEXINPUTS).toBe("/my/styles:");
  });

  it.skipIf(process.platform === "win32")(
    "stops what the program started when time runs out",
    async () => {
      const processIdFile = await writeLatexmkWithHangingPdflatex();
      const [result, pdflatexProcessId] = await Promise.all([
        run("latexmk"),
        waitForRecordedProcessId(processIdFile, TIMEOUT_MS),
      ]);
      expect(result.timedOut).toBe(true);
      expect(await processHasExited(pdflatexProcessId)).toBe(true);
    },
    30_000,
  );

  it("leaves no signal listeners behind", async () => {
    const listeners = () =>
      ["exit", "SIGINT", "SIGTERM", "SIGHUP"].map((name) => process.listenerCount(name));
    const before = listeners();
    await writeFakeExecutable(directory, "latexmk", "");
    await Promise.all([run("latexmk"), run("latexmk"), run("missing").catch(() => undefined)]);
    expect(listeners()).toEqual(before);
  });
});

describe.skipIf(process.platform === "win32")("a server stopped during a compile", () => {
  it("takes the compile with it, and still ends by the signal it was sent", async () => {
    const processIdFile = await writeLatexmkWithHangingPdflatex();
    const runnerModule = new URL("../../../dist/workflow/texPrograms/runTexProgram.js", import.meta.url);
    const server = spawn(
      process.execPath,
      [
        "--input-type=module",
        "--eval",
        `import { runTexProgram } from ${JSON.stringify(runnerModule.href)};
         await runTexProgram({ program: "latexmk", programArguments: [], workingDirectory: ${JSON.stringify(directory)}, timeoutMs: 60000 });`,
      ],
      { stdio: "ignore" },
    );
    const ended = new Promise<NodeJS.Signals | null>((resolveSignal) => {
      server.once("exit", (_exitCode, signal) => resolveSignal(signal));
    });
    const pdflatexProcessId = await waitForRecordedProcessId(processIdFile, 20_000);

    server.kill("SIGTERM");

    expect(await ended).toBe("SIGTERM");
    expect(await processHasExited(pdflatexProcessId)).toBe(true);
  }, 30_000);
});
