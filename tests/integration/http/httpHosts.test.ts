import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { loadHttpTransportConfiguration } from "../../../src/config/httpTransportConfiguration.js";
import { serverEntryPoint } from "../../support/serverUnderTest.js";
import { httpTestToken, McpHttpClient } from "../support/mcpHttpClient.js";

let home: string;
let client: McpHttpClient;

beforeAll(async () => {
  home = mkdtempSync(join(tmpdir(), "overleaf-http-hosts-"));
  client = await McpHttpClient.start({
    HOME: home,
    OVERLEAF_GIT_TOKEN: "olp_test_token",
    OVERLEAF_MCP_WORKSPACE_DIR: join(home, "projects"),
    OVERLEAF_MCP_HTTP_ALLOWED_HOSTS: "papers.example.org, 192.0.2.7:3017",
  });
});

afterAll(async () => {
  await client?.stop();
  rmSync(home, { recursive: true, force: true });
});

function statusForHost(host: string): Promise<number | undefined> {
  return new Promise((resolveStatus, rejectStatus) => {
    const attempt = request(client.url, { method: "POST", headers: { host } }, (response) => {
      response.resume();
      response.once("end", () => resolveStatus(response.statusCode));
    });
    attempt.once("error", rejectStatus);
    attempt.end("{}");
  });
}

describe("the Host header of a request", () => {
  // 401 is the answer to a request without a token, which comes after the Host check.
  it.each(["papers.example.org", "papers.example.org:8443", "192.0.2.7:3017", "localhost:1", "[::1]:3017"])(
    "may be %s",
    async (host) => {
      expect(await statusForHost(host)).toBe(401);
    },
  );

  it.each(["example.org", "papers.example.org.attacker.invalid", "192.0.2.8"])(
    "may not be %s",
    async (host) => {
      expect(await statusForHost(host)).toBe(403);
    },
  );

  it("cannot be configured to something that is not a host name", () => {
    expect(() =>
      loadHttpTransportConfiguration(
        {},
        { OVERLEAF_MCP_HTTP_AUTH_TOKEN: "abc", OVERLEAF_MCP_HTTP_ALLOWED_HOSTS: "not a host" },
      ),
    ).toThrow('OVERLEAF_MCP_HTTP_ALLOWED_HOSTS has "not a host"');
  });
});

describe("a port another program uses", () => {
  it("ends the start with one sentence about it", async () => {
    const port = new URL(client.url).port;
    const child = spawn(process.execPath, [serverEntryPoint, "--http", "--port", port], {
      env: {
        PATH: process.env.PATH,
        HOME: home,
        OVERLEAF_GIT_TOKEN: "olp_test_token",
        OVERLEAF_MCP_HTTP_AUTH_TOKEN: httpTestToken,
      },
      stdio: ["ignore", "ignore", "pipe"],
    });
    let stderr = "";
    child.stderr.on("data", (chunk) => {
      stderr += String(chunk);
    });
    const exitCode = await new Promise((resolveExit) => child.once("close", resolveExit));

    expect(exitCode).toBe(1);
    expect(stderr).toBe(
      `configuration error: Cannot listen on 127.0.0.1:${port}: another program is using that port. Choose another with --port.\n`,
    );
  });
});
