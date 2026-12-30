export type MapsFetch = typeof fetch;

export async function requestGoogleJson(
  url: string,
  options: {
    fetch?: MapsFetch;
    timeoutMs: number;
    method?: "GET" | "POST";
    headers?: Record<string, string>;
    body?: string;
  },
): Promise<{ ok: true; json: unknown } | { ok: false; retryable: boolean; timedOut: boolean }> {
  const fetchImpl = options.fetch ?? fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs);

  try {
    const response = await fetchImpl(url, {
      method: options.method ?? "GET",
      headers: options.headers,
      body: options.body,
      signal: controller.signal,
    });

    if (response.status === 429 || response.status === 503) {
      return { ok: false, retryable: true, timedOut: false };
    }
    if (!response.ok) {
      return { ok: false, retryable: false, timedOut: false };
    }

    try {
      return { ok: true, json: await response.json() };
    } catch {
      return { ok: false, retryable: false, timedOut: false };
    }
  } catch (error) {
    const timedOut = error instanceof Error && error.name === "AbortError";
    return { ok: false, retryable: true, timedOut };
  } finally {
    clearTimeout(timer);
  }
}
