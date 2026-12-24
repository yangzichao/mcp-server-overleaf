import { ConsolePrompt, writeLine } from "../prompts/consolePrompt.js";
import { SetupError } from "../setupError.js";
import type {
  ClientRegistrationOutcome,
  McpClientTarget,
  McpServerLaunchSpecification,
} from "./mcpClientTarget.js";

export interface ClientRegistrations {
  readonly outcomes: readonly ClientRegistrationOutcome[];
  readonly failures: readonly SetupError[];
}

async function askToReplace(client: McpClientTarget, serverName: string): Promise<boolean> {
  const warning = client.replacementWarning ? ` ${client.replacementWarning}` : "";
  const prompt = new ConsolePrompt();
  try {
    return await prompt.askToConfirm(
      `${client.displayName} already has a server called "${serverName}".${warning} Replace it?`,
      true,
    );
  } finally {
    prompt.close();
  }
}

/** One client that cannot be registered does not keep the others from being registered. */
export async function registerWithClients(
  clients: readonly McpClientTarget[],
  launch: McpServerLaunchSpecification,
  options: { readonly replaceWithoutAsking: boolean; readonly canAsk: boolean },
): Promise<ClientRegistrations> {
  const outcomes: ClientRegistrationOutcome[] = [];
  const failures: SetupError[] = [];
  for (const client of clients) {
    try {
      if (!options.replaceWithoutAsking && (await client.isAlreadyRegistered(launch))) {
        if (!options.canAsk) {
          writeLine(
            `${client.displayName} already has a server called "${launch.serverName}", which was left as it is. Pass --yes to replace it.`,
          );
          continue;
        }
        if (!(await askToReplace(client, launch.serverName))) continue;
      }
      outcomes.push(await client.register(launch));
    } catch (error) {
      if (!(error instanceof SetupError)) throw error;
      failures.push(error);
    }
  }
  return { outcomes, failures };
}
