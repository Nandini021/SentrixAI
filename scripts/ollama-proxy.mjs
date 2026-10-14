import { createServer } from "node:http";
import { timingSafeEqual } from "node:crypto";

const host = "127.0.0.1";
const port = Number(process.env.OLLAMA_PROXY_PORT || 11435);
const token = process.env.OLLAMA_PROXY_TOKEN;
const maxBodyBytes = 2 * 1024 * 1024;

if (!token || token.length < 32) {
  console.error("Set OLLAMA_PROXY_TOKEN to a randomly generated value of at least 32 characters.");
  process.exit(1);
}
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error("OLLAMA_PROXY_PORT must be a valid TCP port.");
  process.exit(1);
}

function hasValidToken(header) {
  if (!header?.startsWith("Bearer ")) return false;
  const supplied = Buffer.from(header.slice(7));
  const expected = Buffer.from(token);
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

const server = createServer(async (request, response) => {
  const path = new URL(request.url || "/", "http://localhost").pathname;
  const allowed = (path === "/api/tags" && request.method === "GET") ||
    (path === "/api/chat" && request.method === "POST");

  if (!allowed) {
    response.writeHead(404, { "content-type": "application/json" });
    response.end(JSON.stringify({ error: "Not found" }));
    return;
  }
  if (!hasValidToken(request.headers.authorization)) {
    response.writeHead(401, { "content-type": "application/json", "www-authenticate": "Bearer" });
    response.end(JSON.stringify({ error: "Unauthorized" }));
    return;
  }

  try {
    let body;
    if (request.method === "POST") {
      const chunks = [];
      let size = 0;
      for await (const chunk of request) {
        size += chunk.length;
        if (size > maxBodyBytes) {
          response.writeHead(413, { "content-type": "application/json" });
          response.end(JSON.stringify({ error: "Request body too large" }));
          return;
        }
        chunks.push(chunk);
      }
      body = Buffer.concat(chunks);
    }

    const upstream = await fetch(`http://127.0.0.1:11434${path}`, {
      method: request.method,
      headers: request.method === "POST" ? { "content-type": "application/json" } : undefined,
      body,
      signal: AbortSignal.timeout(120_000),
    });
    response.writeHead(upstream.status, {
      "content-type": upstream.headers.get("content-type") || "application/json",
      "cache-control": "no-store",
    });
    response.end(Buffer.from(await upstream.arrayBuffer()));
  } catch (error) {
    const message = error instanceof Error && error.name === "TimeoutError"
      ? "Ollama request timed out"
      : "Ollama is unavailable";
    response.writeHead(502, { "content-type": "application/json", "cache-control": "no-store" });
    response.end(JSON.stringify({ error: message }));
  }
});

server.listen(port, host, () => {
  console.log(`Token-protected Ollama proxy listening on http://${host}:${port}`);
});
