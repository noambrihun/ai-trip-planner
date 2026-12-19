import OpenAI, {
  APIConnectionTimeoutError,
  APIError,
  RateLimitError,
  type ClientOptions,
} from "openai";
import {
  invalidItinerarySettingsMessage,
  readItinerarySettings,
} from "@/lib/ai/itinerary-settings";

const apiKeyName = "OPENAI_API_KEY";
const maxTextLength = 24_000;

const unavailableMessage = "יצירת המסלול אינה זמינה כרגע. נסו שוב מאוחר יותר.";
const failedMessage = "יצירת המסלול נכשלה. נסו שוב מאוחר יותר.";
const timeoutMessage = "יצירת המסלול נמשכה זמן רב מדי. נסו שוב מאוחר יותר.";
const limitedMessage = "חרגנו ממגבלת הבקשות. נסו שוב מאוחר יותר.";
const tooLongMessage = "הבקשה ארוכה מדי. נסו שוב עם פחות פרטים.";

type FetchImpl = NonNullable<ClientOptions["fetch"]>;

export type ItineraryModelRequest = {
  instructions: string;
  input: string;
};

export type ItinerarySource = {
  url: string;
  title: string | null;
};

export type ItineraryModelUsage = {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  webSearchRequests: number;
};

export type ItineraryModelResult =
  | {
      ok: true;
      outputText: string;
      sources: ItinerarySource[];
      usage: ItineraryModelUsage;
      model: string;
    }
  | {
      ok: false;
      code: "settings" | "unavailable" | "timeout" | "limited" | "failed";
      message: string;
    };

export async function requestItineraryModel(
  request: ItineraryModelRequest,
  options?: { fetch?: FetchImpl },
): Promise<ItineraryModelResult> {
  assertServerOnly();

  const settings = readItinerarySettings();
  if (!settings.ok) {
    return { ok: false, code: "settings", message: settings.message || invalidItinerarySettingsMessage };
  }

  const apiKey = readApiKey();
  if (!apiKey) {
    return { ok: false, code: "unavailable", message: unavailableMessage };
  }

  const instructions = request.instructions.trim();
  const input = request.input.trim();
  if (instructions.length === 0 || input.length === 0) {
    return { ok: false, code: "failed", message: failedMessage };
  }
  if (instructions.length > maxTextLength || input.length > maxTextLength) {
    return { ok: false, code: "failed", message: tooLongMessage };
  }

  const client = new OpenAI({
    apiKey,
    timeout: settings.settings.requestTimeoutMs,
    maxRetries: 0,
    logLevel: "error",
    fetch: options?.fetch,
  });

  try {
    const response = await client.responses.create({
      model: settings.settings.model,
      instructions,
      input,
      max_output_tokens: settings.settings.maxOutputTokens,
      max_tool_calls: settings.settings.maxSearches,
      store: false,
      reasoning: { effort: settings.settings.reasoningEffort },
      tools: [
        {
          type: "web_search",
          search_context_size: settings.settings.searchContextSize,
          external_web_access: true,
          user_location: {
            type: "approximate",
            country: "IL",
            timezone: "Asia/Jerusalem",
          },
        },
      ],
      include: ["web_search_call.action.sources"],
    });

    if (response.error || response.status !== "completed") {
      logSafeOpenAiFailure({
        stage: "incomplete",
        httpStatus: null,
        errorCode: response.error?.code ?? response.status ?? null,
        requestId: response.id ?? null,
        model: response.model ?? settings.settings.model,
      });
      return { ok: false, code: "failed", message: failedMessage };
    }

    const outputText = response.output_text.trim();
    if (outputText.length === 0) {
      logSafeOpenAiFailure({
        stage: "empty_output",
        httpStatus: 200,
        errorCode: "empty_output",
        requestId: response.id ?? null,
        model: response.model ?? settings.settings.model,
      });
      return { ok: false, code: "failed", message: failedMessage };
    }

    return {
      ok: true,
      outputText,
      sources: readSources(response),
      usage: {
        inputTokens: response.usage?.input_tokens ?? 0,
        outputTokens: response.usage?.output_tokens ?? 0,
        totalTokens: response.usage?.total_tokens ?? 0,
        webSearchRequests: response.tool_usage?.web_search.num_requests ?? 0,
      },
      model: response.model,
    };
  } catch (error) {
    const details = readSafeOpenAiError(error);
    logSafeOpenAiFailure({
      stage: "exception",
      httpStatus: details.httpStatus,
      errorCode: details.errorCode,
      requestId: details.requestId,
      model: settings.settings.model,
    });
    return mapRequestError(error);
  }
}

function readApiKey() {
  const value = process.env[apiKeyName];
  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();
  if (trimmed.length < 12 || /\s/.test(trimmed)) {
    return null;
  }

  return trimmed;
}

function readSafeOpenAiError(error: unknown) {
  if (error instanceof APIError) {
    return {
      name: error.name,
      httpStatus: error.status ?? null,
      errorCode: error.code ?? error.type ?? null,
      requestId: error.requestID ?? null,
      param: error.param ?? null,
    };
  }

  return {
    name: error instanceof Error ? error.name : "unknown",
    httpStatus: null,
    errorCode: null,
    requestId: null,
    param: null,
  };
}

function logSafeOpenAiFailure(input: {
  stage: string;
  httpStatus: number | null;
  errorCode: string | null;
  requestId: string | null;
  model: string;
}) {
  console.error("openai_itinerary_failed", {
    stage: input.stage,
    httpStatus: input.httpStatus,
    errorCode: input.errorCode,
    requestId: input.requestId,
    model: input.model,
  });
}

function mapRequestError(error: unknown): ItineraryModelResult {
  if (error instanceof APIConnectionTimeoutError || isAbortError(error)) {
    return { ok: false, code: "timeout", message: timeoutMessage };
  }

  if (error instanceof RateLimitError) {
    return { ok: false, code: "limited", message: limitedMessage };
  }

  if (error instanceof APIError && (error.status === 401 || error.status === 403)) {
    return { ok: false, code: "unavailable", message: unavailableMessage };
  }

  return { ok: false, code: "failed", message: failedMessage };
}

function isAbortError(error: unknown) {
  return error instanceof Error && error.name === "AbortError";
}

function readSources(response: OpenAI.Responses.Response) {
  const found = new Map<string, ItinerarySource>();

  for (const item of response.output) {
    if (item.type === "web_search_call") {
      const action = item.action;
      if (action.type === "search") {
        for (const source of action.sources ?? []) {
          rememberSource(found, source.url, null);
        }
      } else if (action.url) {
        rememberSource(found, action.url, null);
      }
      continue;
    }

    if (item.type !== "message") {
      continue;
    }

    for (const content of item.content) {
      if (content.type !== "output_text") {
        continue;
      }

      for (const annotation of content.annotations) {
        if (annotation.type === "url_citation") {
          rememberSource(found, annotation.url, annotation.title);
        }
      }
    }
  }

  return [...found.values()];
}

function rememberSource(found: Map<string, ItinerarySource>, url: string, title: string | null) {
  if (!isPublicHttpsUrl(url)) {
    return;
  }

  const current = found.get(url);
  if (!current) {
    found.set(url, { url, title });
    return;
  }

  if (!current.title && title) {
    found.set(url, { url, title });
  }
}

function isPublicHttpsUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.username.length === 0 && url.password.length === 0;
  } catch {
    return false;
  }
}

function assertServerOnly() {
  if (typeof window !== "undefined") {
    throw new Error("החיבור לשירות המסלול זמין רק בצד השרת.");
  }
}
