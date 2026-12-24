import { reviewCredentialSecrets } from "../config/review/reviewCredentials.js";
import { redactSecrets } from "../config/secretRedaction.js";
import type { ServerConfiguration } from "../config/serverConfiguration.js";

/** A self-hosted instance behind a proxy can need https://user:password@host as its address. */
function passwordsInAddress(address: string): readonly string[] {
  try {
    const { password } = new URL(address);
    return [password, decodeURIComponent(password)];
  } catch {
    return [];
  }
}

/** Removes every credential this server was given from text that is about to reach the model. */
export function redactConfiguredSecrets(text: string, configuration: ServerConfiguration): string {
  return redactSecrets(text, [
    configuration.overleafGitToken,
    ...passwordsInAddress(configuration.overleafGitBaseUrl),
    ...configuration.registeredProjects.map((project) => project.overleafGitToken ?? ""),
    // The session cookie is the review tools' credential and covers the whole account.
    ...reviewCredentialSecrets(configuration.reviewCredentials),
  ]);
}
