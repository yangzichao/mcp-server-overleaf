import type { ChildProcess } from "node:child_process";

/**
 * latexmk starts pdflatex and bibtex as its own children, and stopping latexmk alone leaves them
 * running: a document that loops forever would keep a processor busy long after its compile was
 * reported as timed out. So each TeX program leads a process group, and the group is stopped.
 *
 * Windows has no process groups; there only the program itself is stopped.
 */
export const LEADS_PROCESS_GROUP = process.platform !== "win32";

const TERMINATING_SIGNALS = ["SIGINT", "SIGTERM", "SIGHUP"] as const;

const runningPrograms = new Set<ChildProcess>();

export function signalProcessGroup(program: ChildProcess, signal: NodeJS.Signals): void {
  if (program.pid === undefined) return;
  try {
    if (LEADS_PROCESS_GROUP) process.kill(-program.pid, signal);
    else program.kill(signal);
  } catch {
    // The whole group has already exited.
  }
}

function stopRunningPrograms(): void {
  for (const program of runningPrograms) signalProcessGroup(program, "SIGKILL");
}

function stopRunningProgramsAndExit(signal: NodeJS.Signals): void {
  stopRunningPrograms();
  stopWatchingForExit();
  // Without a listener the signal ends the process, as it would have with nothing running. The
  // HTTP transport has its own listener, and then exiting is its decision.
  if (process.listenerCount(signal) === 0) process.kill(process.pid, signal);
}

function watchForExit(): void {
  process.on("exit", stopRunningPrograms);
  for (const signal of TERMINATING_SIGNALS) process.on(signal, stopRunningProgramsAndExit);
}

function stopWatchingForExit(): void {
  process.off("exit", stopRunningPrograms);
  for (const signal of TERMINATING_SIGNALS) process.off(signal, stopRunningProgramsAndExit);
}

/**
 * A program in its own group no longer gets the Ctrl-C or the SIGTERM that ends this server, so
 * the server passes it on for as long as the program runs.
 */
export function stopWithThisServer(program: ChildProcess): () => void {
  if (runningPrograms.size === 0) watchForExit();
  runningPrograms.add(program);
  return () => {
    if (runningPrograms.delete(program) && runningPrograms.size === 0) stopWatchingForExit();
  };
}
