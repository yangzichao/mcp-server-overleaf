import { describe, expect, it } from "vitest";

import { loadServerConfigurationFromEnvironment } from "../../src/config/serverConfiguration.js";
import { redactConfiguredSecrets } from "../../src/tools/redactConfiguredSecrets.js";

describe("redactConfiguredSecrets", () => {
  it("removes the token, and the password of a Git address, however the address writes it", () => {
    const configuration = loadServerConfigurationFromEnvironment({
      OVERLEAF_GIT_TOKEN: "olp_secret",
      OVERLEAF_PROJECT_ID: "64a1b2c3d4e5f6a7b8c9d0e1",
      OVERLEAF_GIT_BASE_URL: "https://proxy:p%40ssword@git.example.org",
    });
    expect(
      redactConfiguredSecrets(
        "olp_secret at https://proxy:p%40ssword@git.example.org, or p@ssword",
        configuration,
      ),
    ).toBe("***REDACTED*** at https://proxy:***REDACTED***@git.example.org, or ***REDACTED***");
  });
});
