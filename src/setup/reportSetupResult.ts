import type { ClientRegistrationOutcome, McpServerLaunchSpecification } from "./clients/mcpClientTarget.js";
import { describeManualEntry } from "./clients/mcpServerEntry.js";
import { writeLine } from "./prompts/consolePrompt.js";
import type { SetupError } from "./setupError.js";

export function reportManualConfiguration(launch: McpServerLaunchSpecification): void {
  writeLine();
  writeLine("No supported client was found on this computer, so nothing was registered.");
  writeLine("Add this to the MCP configuration of the client you use:");
  writeLine();
  writeLine(describeManualEntry(launch));
}

/** Setup did not do all it was asked to, so it also exits with a failure. */
export function reportFailedRegistrations(failures: readonly SetupError[]): void {
  for (const failure of failures) {
    process.stderr.write(`\nsetup: ${failure.message}\n${failure.remedy ? `${failure.remedy}\n` : ""}`);
    process.exitCode = 1;
  }
}

export function reportRegistrations(
  outcomes: readonly ClientRegistrationOutcome[],
  configurationFilePath: string,
  serverName: string,
): void {
  writeLine();
  writeLine("Done.");
  for (const outcome of outcomes) writeLine(`  ${outcome.detail}`);
  writeLine(`  Project and token: ${configurationFilePath}`);

  const restarting = outcomes.filter((outcome) => outcome.restartRequired);
  if (restarting.length > 0) {
    writeLine();
    writeLine("Quit and reopen these before the server appears:");
    for (const outcome of restarting) writeLine(`  ${outcome.detail.split(":")[0]}`);
  }

  writeLine();
  writeLine(`Then ask the assistant to list the files in your Overleaf project. If "${serverName}"`);
  writeLine("shows up but the files do not, the error text says which part failed.");
}
