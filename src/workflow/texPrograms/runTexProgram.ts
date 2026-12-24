import { spawn } from "node:child_process";

import { environmentWithoutOverleafSecrets } from "./environmentWithoutOverleafSecrets.js";
import { LEADS_PROCESS_GROUP, signalProcessGroup, stopWithThisServer } from "./processGroups.js";

const MAXIMUM_CAPTURED_CHARACTERS = 32 * 1024 * 1024;

/** How long a program gets to stop after SIGTERM before it is killed outright. */
const TERMINATION_GRACE_MS = 1_000;

export interface TexProgramRun {
  readonly stdout: string;
  readonly stderr: string;
  /** Null when a signal ended the program. */
  readonly exitCode: number | null;
  readonly timedOut: boolean;
}

/** The program is not on PATH. */
export class TexProgramNotFoundError extends Error {}

/**
 * Runs latexmk or texcount in the project directory, and answers once it and everything it
 * started have exited or been stopped. A failing exit code is an ordinary answer.
 */
export function runTexProgram(options: {
  program: string;
  programArguments: readonly string[];
  workingDirectory: string;
  timeoutMs: number;
}): Promise<TexProgramRun> {
  const { program, programArguments, workingDirectory, timeoutMs } = options;

  return new Promise((resolveRun, rejectRun) => {
    const child = spawn(program, [...programArguments], {
      cwd: workingDirectory,
      env: environmentWithoutOverleafSecrets(),
      detached: LEADS_PROCESS_GROUP,
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
    });
    const forgetProgram = stopWithThisServer(child);

    let killTimer: NodeJS.Timeout | undefined;
    const stop = () => {
      if (killTimer) return;
      signalProcessGroup(child, "SIGTERM");
      killTimer = setTimeout(() => {
        signalProcessGroup(child, "SIGKILL");
        // A program that left the group can still hold the pipes open, and "close" waits for them.
        child.stdout.destroy();
        child.stderr.destroy();
      }, TERMINATION_GRACE_MS);
    };

    let timedOut = false;
    const timeoutTimer = setTimeout(() => {
      timedOut = true;
      stop();
    }, timeoutMs);

    const captured = { stdout: "", stderr: "" };
    let printedTooMuch = false;
    for (const stream of ["stdout", "stderr"] as const) {
      child[stream].setEncoding("utf8");
      child[stream].on("data", (chunk: string) => {
        if (captured[stream].length + chunk.length > MAXIMUM_CAPTURED_CHARACTERS) {
          printedTooMuch = true;
          stop();
          return;
        }
        captured[stream] += chunk;
      });
    }

    const settle = () => {
      clearTimeout(timeoutTimer);
      clearTimeout(killTimer);
      forgetProgram();
    };
    child.once("error", (error: NodeJS.ErrnoException) => {
      settle();
      rejectRun(error.code === "ENOENT" ? new TexProgramNotFoundError(error.message) : error);
    });
    child.once("close", (exitCode) => {
      settle();
      if (printedTooMuch) {
        rejectRun(new Error(`${program} printed more than 32 MB and was stopped.`));
        return;
      }
      resolveRun({ ...captured, exitCode, timedOut });
    });
  });
}
