import { requestItineraryModel } from "../lib/ai/openai-responses.ts";

const testKey = "sk-test-local-only";
const names = ["OPENAI_API_KEY", "ITINERARY_MAX_DAYS", "ITINERARY_REQUEST_TIMEOUT_MS"];
const previous = new Map(names.map((name) => [name, process.env[name]]));

function restoreEnv() {
  for (const name of names) {
    const value = previous.get(name);
    if (value === undefined) {
      delete process.env[name];
    } else {
      process.env[name] = value;
    }
  }
}

function responseBody(status: "completed" | "failed") {
  return {
    id: "resp_test",
    object: "response",
    created_at: 1,
    status,
    error: null,
    incomplete_details: null,
    instructions: "הוראות",
    metadata: {},
    model: "gpt-6.1-terra",
    output: [
      {
        id: "ws_test",
        type: "web_search_call",
        status: "completed",
        action: {
          type: "search",
          queries: ["acropolis tickets"],
          sources: [
            { type: "url", url: "https://example.com/tickets?utm_source=openai" },
            { type: "url", url: "http://example.com/insecure" },
          ],
        },
      },
      {
        id: "msg_test",
        type: "message",
        role: "assistant",
        status: "completed",
        content: [
          {
            type: "output_text",
            text: "מסלול לדוגמה",
            annotations: [
              {
                type: "url_citation",
                url: "https://example.com/tickets?utm_source=openai",
                title: "כרטיסים",
                start_index: 0,
                end_index: 4,
              },
            ],
          },
        ],
      },
    ],
    parallel_tool_calls: true,
    temperature: 1,
    tool_choice: "auto",
    tools: [],
    top_p: 1,
    output_text: "מסלול לדוגמה",
    usage: {
      input_tokens: 20,
      output_tokens: 10,
      total_tokens: 30,
      input_tokens_details: { cached_tokens: 0, cache_write_tokens: 0 },
      output_tokens_details: { reasoning_tokens: 0 },
    },
    tool_usage: {
      image_gen: {
        input_tokens: 0,
        input_tokens_details: { image_tokens: 0, text_tokens: 0 },
        output_tokens: 0,
        total_tokens: 0,
      },
      web_search: { num_requests: 1 },
    },
  };
}

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

type Captured = {
  url: string;
  authorization: string;
  body: unknown;
};

function capturingFetch(status: number, body: unknown, captured: Captured[]) {
  return async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : null;
    const url = request?.url ?? String(input);
    const headers = new Headers(request?.headers);
    if (init?.headers) {
      new Headers(init.headers).forEach((value, key) => headers.set(key, value));
    }
    const rawBody = typeof init?.body === "string" ? init.body : null;
    captured.push({
      url,
      authorization: headers.get("authorization") ?? "",
      body: rawBody ? JSON.parse(rawBody) : null,
    });
    return jsonResponse(status, body);
  };
}

function containsSecret(value: string) {
  return value.includes(testKey) || value.includes("OPENAI_API_KEY");
}

try {
  delete process.env.OPENAI_API_KEY;
  delete process.env.ITINERARY_MAX_DAYS;
  const missingKeyCalls: Captured[] = [];
  const missingKey = await requestItineraryModel(
    { instructions: "הוראות", input: "פרטים" },
    { fetch: capturingFetch(200, responseBody("completed"), missingKeyCalls) },
  );

  process.env.ITINERARY_MAX_DAYS = "0";
  process.env.OPENAI_API_KEY = testKey;
  const invalidCalls: Captured[] = [];
  const invalidSettings = await requestItineraryModel(
    { instructions: "הוראות", input: "פרטים" },
    { fetch: capturingFetch(200, responseBody("completed"), invalidCalls) },
  );
  delete process.env.ITINERARY_MAX_DAYS;

  const successCalls: Captured[] = [];
  const success = await requestItineraryModel(
    { instructions: "הוראות", input: "פרטים" },
    { fetch: capturingFetch(200, responseBody("completed"), successCalls) },
  );
  const requestBody = successCalls[0]?.body as {
    model?: string;
    store?: boolean;
    max_output_tokens?: number;
    max_tool_calls?: number;
    reasoning?: { effort?: string };
    tools?: Array<{
      type?: string;
      search_context_size?: string;
      user_location?: { type?: string; country?: string; timezone?: string };
    }>;
    include?: string[];
    text?: {
      format?: {
        type?: string;
        name?: string;
        strict?: boolean;
        schema?: {
          required?: string[];
          properties?: {
            tripSummary?: { type?: string };
            schemaVersion?: { enum?: number[] };
            days?: { items?: { properties?: { morning?: { type?: string } } } };
          };
        };
      };
    };
  } | null;

  const limited = await requestItineraryModel(
    { instructions: "הוראות", input: "פרטים" },
    { fetch: capturingFetch(429, { error: { message: testKey, type: "rate_limit" } }, []) },
  );
  const unauthorized = await requestItineraryModel(
    { instructions: "הוראות", input: "פרטים" },
    { fetch: capturingFetch(401, { error: { message: testKey, type: "auth" } }, []) },
  );
  const aborted = await requestItineraryModel(
    { instructions: "הוראות", input: "פרטים" },
    {
      fetch: async () => {
        const error = new Error("The operation was aborted");
        error.name = "AbortError";
        throw error;
      },
    },
  );
  const blankCalls: Captured[] = [];
  const blank = await requestItineraryModel(
    { instructions: " ", input: "פרטים" },
    { fetch: capturingFetch(200, responseBody("completed"), blankCalls) },
  );

  const publicText = JSON.stringify({
    missingKey,
    invalidSettings,
    success,
    limited,
    unauthorized,
    aborted,
    blank,
  });

  const report = {
    missingKeyBlocked:
      !missingKey.ok &&
      missingKey.code === "unavailable" &&
      missingKeyCalls.length === 0 &&
      !containsSecret(missingKey.message),
    invalidSettingsBlocked:
      !invalidSettings.ok && invalidSettings.code === "settings" && invalidCalls.length === 0,
    mockedSuccess:
      success.ok &&
      success.outputText === "מסלול לדוגמה" &&
      success.model === "gpt-6.1-terra" &&
      success.usage.inputTokens === 20 &&
      success.usage.webSearchRequests === 1 &&
      success.sources.length === 1 &&
      success.sources[0]?.url === "https://example.com/tickets" &&
      success.sources[0]?.title === "כרטיסים",
    requestShape:
      successCalls.length === 1 &&
      successCalls[0]?.url === "https://api.openai.com/v1/responses" &&
      successCalls[0]?.authorization === `Bearer ${testKey}` &&
      requestBody?.model === "gpt-6.1-terra" &&
      requestBody.store === false &&
      requestBody.max_output_tokens === 24000 &&
      requestBody.max_tool_calls === 16 &&
      requestBody.reasoning?.effort === "low" &&
      requestBody.tools?.[0]?.type === "web_search" &&
      requestBody.tools[0]?.search_context_size === "low" &&
      requestBody.tools[0]?.user_location?.type === "approximate" &&
      requestBody.tools[0]?.user_location?.country === "IL" &&
      requestBody.include?.[0] === "web_search_call.action.sources" &&
      requestBody.text?.format?.type === "json_schema" &&
      requestBody.text.format.name === "itinerary_response" &&
      requestBody.text.format.strict === true &&
      requestBody.text.format.schema?.required?.includes("tripSummary") === true &&
      requestBody.text.format.schema?.required?.includes("schemaVersion") === true &&
      requestBody.text.format.schema?.properties?.tripSummary?.type === "string" &&
      requestBody.text.format.schema?.properties?.schemaVersion?.enum?.[0] === 2 &&
      requestBody.text.format.schema?.properties?.days?.items?.properties?.morning?.type === "array",
    errorsAreHebrew:
      !limited.ok &&
      limited.code === "limited" &&
      !unauthorized.ok &&
      unauthorized.code === "unavailable" &&
      !aborted.ok &&
      aborted.code === "timeout" &&
      !blank.ok &&
      blankCalls.length === 0 &&
      !containsSecret(publicText),
  };

  console.log(JSON.stringify(report));
  if (Object.values(report).some((value) => value !== true)) {
    process.exitCode = 1;
  }
} finally {
  restoreEnv();
}
