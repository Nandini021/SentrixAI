export class OllamaError extends Error {
  public readonly code: string;
  public readonly statusCode?: number;

  constructor(message: string, code: string, statusCode?: number) {
    super(message);
    this.name = "OllamaError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface ChatOptions {
  host?: string;
  model?: string;
  timeoutMs?: number;
  temperature?: number;
}

export interface ChatResponse {
  text: string;
  latencyMs: number;
  model: string;
}

export interface OllamaHealth {
  reachable: boolean;
  models: string[];
  error?: string;
}

export function getOllamaHost(): string {
  const host = process.env.OLLAMA_HOST?.trim() || "http://localhost:11434";
  return host.replace(/\/+$/, "");
}

export function getOllamaModel(): string {
  return process.env.OLLAMA_MODEL?.trim() || "llama3.2:3b";
}

function getOllamaHeaders(): Record<string, string> {
  const headers: Record<string, string> = { Accept: "application/json" };
  const apiKey = process.env.OLLAMA_API_KEY?.trim();
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
  return headers;
}

/**
 * Pings Ollama endpoint to check availability and list installed models.
 */
export async function checkOllamaHealth(timeoutMs = 3000): Promise<OllamaHealth> {
  const host = getOllamaHost();
  try {
    const res = await fetch(`${host}/api/tags`, {
      signal: AbortSignal.timeout(timeoutMs),
      headers: getOllamaHeaders(),
    });
    if (!res.ok) {
      return {
        reachable: false,
        models: [],
        error: `HTTP ${res.status}: ${res.statusText}`,
      };
    }
    const data = (await res.json()) as { models?: Array<{ name: string; model?: string }> };
    const models = Array.isArray(data.models)
      ? data.models.map((m) => m.name || m.model || "").filter(Boolean)
      : [];
    return { reachable: true, models };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { reachable: false, models: [], error: message };
  }
}

/**
 * Sends a chat completion request to the local Ollama instance.
 */
export async function generateChatCompletion(
  messages: ChatMessage[],
  options?: ChatOptions
): Promise<ChatResponse> {
  const host = (options?.host || getOllamaHost()).replace(/\/+$/, "");
  const model = options?.model || getOllamaModel();
  const envTimeout = process.env.OLLAMA_TIMEOUT_MS ? Number(process.env.OLLAMA_TIMEOUT_MS) : undefined;
  const timeoutMs = options?.timeoutMs ?? (envTimeout && !isNaN(envTimeout) ? envTimeout : 30000);
  const temperature = options?.temperature ?? 0.1;

  const startTime = Date.now();

  let response: Response;
  try {
    response = await fetch(`${host}/api/chat`, {
      method: "POST",
      headers: {
        ...getOllamaHeaders(),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        messages,
        stream: false,
        options: {
          temperature,
        },
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err: unknown) {
    const latencyMs = Date.now() - startTime;
    if (err instanceof Error && err.name === "TimeoutError") {
      throw new OllamaError(
        `Ollama request timed out after ${timeoutMs}ms`,
        "TIMEOUT"
      );
    }
    const message = err instanceof Error ? err.message : String(err);
    throw new OllamaError(
      `Failed to connect to Ollama at ${host}: ${message}`,
      "CONNECTION_FAILED"
    );
  }

  const latencyMs = Date.now() - startTime;

  if (!response.ok) {
    let errorDetail = response.statusText;
    try {
      const errBody = (await response.json()) as { error?: string };
      if (errBody.error) errorDetail = errBody.error;
    } catch {
      // ignore body parsing error
    }
    throw new OllamaError(
      `Ollama returned HTTP ${response.status}: ${errorDetail}`,
      "API_ERROR",
      response.status
    );
  }

  let data: { message?: { content?: string } };
  try {
    data = (await response.json()) as { message?: { content?: string } };
  } catch (err) {
    throw new OllamaError(
      `Failed to parse JSON response from Ollama: ${err instanceof Error ? err.message : String(err)}`,
      "INVALID_RESPONSE"
    );
  }

  const text = data.message?.content?.trim() || "";
  return {
    text,
    latencyMs,
    model,
  };
}
