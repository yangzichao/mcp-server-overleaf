import { timingSafeEqual } from "node:crypto";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { isIPv6 } from "node:net";
import { hostHeaderValidation, toNodeHandler } from "@modelcontextprotocol/node";
import { createMcpHandler } from "@modelcontextprotocol/server";

import { ConfigurationError } from "../config/configurationError.js";
import type { HttpTransportConfiguration } from "../config/httpTransportConfiguration.js";
import { createOverleafMcpServer } from "../server/createOverleafMcpServer.js";
import type { ToolContext } from "../tools/toolContext.js";

function bearerTokenMatches(presentedToken: string, expectedToken: string): boolean {
  const presented = Buffer.from(presentedToken);
  const expected = Buffer.from(expectedToken);
  if (presented.length !== expected.length) return false;
  return timingSafeEqual(presented, expected);
}

function isAuthorized(request: IncomingMessage, expectedToken: string | null): boolean {
  if (expectedToken === null) return true;
  const authorizationHeader = request.headers.authorization;
  if (!authorizationHeader?.startsWith("Bearer ")) return false;
  return bearerTokenMatches(authorizationHeader.slice("Bearer ".length).trim(), expectedToken);
}

function rejectUnauthorized(response: ServerResponse): void {
  response.writeHead(401, {
    "content-type": "application/json",
    "www-authenticate": 'Bearer realm="mcp-server-overleaf"',
  });
  response.end(JSON.stringify({ error: "unauthorized" }));
}

/** An address as a URL and a Host header write it: IPv6 goes in brackets. */
function hostInUrl(host: string): string {
  return isIPv6(host) ? `[${host}]` : host;
}

const ALL_INTERFACES: readonly string[] = ["0.0.0.0", "::"];

function listen(httpServer: Server, { host, port }: HttpTransportConfiguration): Promise<void> {
  return new Promise((resolveListening, rejectListening) => {
    httpServer.once("error", (error: NodeJS.ErrnoException) => {
      const reason =
        error.code === "EADDRINUSE"
          ? "another program is using that port. Choose another with --port"
          : error.message;
      rejectListening(new ConfigurationError(`Cannot listen on ${hostInUrl(host)}:${port}: ${reason}.`));
    });
    httpServer.listen(port, host, resolveListening);
  });
}

/**
 * For remote MCP clients that connect over the network instead of spawning a process.
 *
 * The tool implementations are shared verbatim with the stdio transport; only the
 * framing differs. Requests are rejected before they reach the MCP handler unless
 * they carry the configured bearer token.
 */
export async function serveOverStreamableHttp(
  context: ToolContext,
  httpConfiguration: HttpTransportConfiguration,
): Promise<void> {
  const handler = createMcpHandler(() => createOverleafMcpServer(context));
  const nodeHandler = toNodeHandler(handler);
  const validateHostHeader = hostHeaderValidation([
    hostInUrl(httpConfiguration.host),
    "localhost",
    "127.0.0.1",
    "[::1]",
    ...httpConfiguration.allowedHostNames,
  ]);

  const httpServer = createServer((request, response) => {
    if (!validateHostHeader(request, response)) return;
    if (!isAuthorized(request, httpConfiguration.bearerToken)) {
      rejectUnauthorized(response);
      return;
    }
    void nodeHandler(request, response);
  });

  await listen(httpServer, httpConfiguration);

  process.stderr.write(
    `mcp-server-overleaf: listening on http://${hostInUrl(httpConfiguration.host)}:${httpConfiguration.port} ` +
      `(${httpConfiguration.bearerToken ? "bearer token required" : "UNAUTHENTICATED"})\n`,
  );

  if (ALL_INTERFACES.includes(httpConfiguration.host) && httpConfiguration.allowedHostNames.length === 0) {
    process.stderr.write(
      "mcp-server-overleaf: only requests addressed to localhost are accepted. List the names or addresses other machines use for this one in OVERLEAF_MCP_HTTP_ALLOWED_HOSTS.\n",
    );
  }

  const shutDown = async (): Promise<void> => {
    await handler.close();
    httpServer.close();
    process.exit(0);
  };
  process.on("SIGINT", () => void shutDown());
  process.on("SIGTERM", () => void shutDown());
}
