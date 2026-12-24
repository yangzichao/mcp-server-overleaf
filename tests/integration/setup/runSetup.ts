import { spawn } from "node:child_process";

import { serverEntryPoint } from "../../support/serverUnderTest.js";

export interface SetupRun {
  readonly exitCode: number | null;
  readonly stdout: string;
  readonly stderr: string;
}

/** Runs the real command. Set HOME, or it registers with the clients of whoever runs the tests. */
export function runSetup(
  args: readonly string[],
  options: {
    configurationHome: string;
    gitBaseUrl: string;
    token?: string;
    environment?: NodeJS.ProcessEnv;
  },
): Promise<SetupRun> {
  return new Promise((resolveRun, rejectRun) => {
    const child = spawn(process.execPath, [serverEntryPoint, "setup", ...args], {
      env: {
        ...process.env,
        XDG_CONFIG_HOME: options.configurationHome,
        APPDATA: options.configurationHome,
        OVERLEAF_GIT_BASE_URL: options.gitBaseUrl,
        ...options.environment,
      },
      stdio: ["pipe", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => {
      stdout += String(chunk);
    });
    child.stderr.on("data", (chunk) => {
      stderr += String(chunk);
    });
    child.on("error", rejectRun);
    child.on("close", (exitCode) => resolveRun({ exitCode, stdout, stderr }));
    child.stdin.end(options.token ?? "");
  });
}
