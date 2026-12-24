export interface McpServerLaunchSpecification {
  readonly serverName: string;
  readonly command: string;
  readonly args: readonly string[];
  /** Empty unless the server would not find its configuration on its own. */
  readonly environment: Readonly<Record<string, string>>;
}

export interface ClientRegistrationOutcome {
  /** Where the registration landed, in words the user can check themselves. */
  readonly detail: string;
  readonly restartRequired: boolean;
}

export interface McpClientTarget {
  readonly id: string;
  readonly displayName: string;
  /** What replacing a registration loses besides the command, as a sentence, or nothing. */
  readonly replacementWarning?: string;
  isAvailable(): Promise<boolean>;
  isAlreadyRegistered(launch: McpServerLaunchSpecification): Promise<boolean>;
  register(launch: McpServerLaunchSpecification): Promise<ClientRegistrationOutcome>;
}
