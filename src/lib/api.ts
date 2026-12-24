// Typed API client for the Express service. Server Components and the browser
// both use this — on the server it talks to the API's internal origin, on the
// browser it talks to `/api/v1/*` so cookies stay first-party (the Next.js
// rewrite in next.config.mjs forwards those paths).

export type ApiError = {
  code: string;
  message: string;
  fields?: Record<string, string>;
};

export type ApiResponse<T> = { data: T } | { error: ApiError };

function base(): string {
  if (typeof window !== "undefined") return "/api/v1";
  // Server-side: talk to the API directly if configured; otherwise fall
  // back to the public rewrite path so dev works end-to-end.
  const direct = process.env.API_ORIGIN;
  return direct ? `${direct}/v1` : "/api/v1";
}

export class ApiClientError extends Error {
  constructor(public code: string, message: string, public fields?: Record<string, string>) {
    super(message);
  }
}

// While a page is being built on the server, a sleeping or unreachable API must
// not hold it up: public reads give up early and the page shows its empty state.
// Signed-in checks (they carry a cookie) wait longer, because there is nothing
// useful to show without them.
const PUBLIC_WAIT_MS = 5_000;
const SIGNED_IN_WAIT_MS = 25_000;

async function request(url: string, init: RequestInit): Promise<Response> {
  if (typeof window !== "undefined") return fetch(url, init);
  const isRead = init.method === "GET";
  const wait = new Headers(init.headers).has("cookie") ? SIGNED_IN_WAIT_MS : PUBLIC_WAIT_MS;
  const signal = init.signal ?? (isRead ? AbortSignal.timeout(wait) : undefined);
  try {
    return await fetch(url, { ...init, signal });
  } catch (err) {
    // A reused connection the API had already closed fails at once. Asking
    // again is safe for reads only.
    if (!isRead || signal?.aborted) throw err;
    return fetch(url, { ...init, signal });
  }
}

export async function api<T>(
  path: string,
  init: RequestInit & { json?: unknown; tags?: string[]; revalidate?: number } = {}
): Promise<T> {
  const { json, headers, tags, revalidate, ...rest } = init;
  const h = new Headers(headers);
  const method = (rest.method ?? (json !== undefined ? "POST" : "GET")).toUpperCase();
  if (json !== undefined) h.set("content-type", "application/json");

  // On the server, we're bypassing the Next rewrite layer, so include the
  // internal secret directly.
  if (typeof window === "undefined" && process.env.INTERNAL_PROXY_SECRET) {
    h.set("x-internal-secret", process.env.INTERNAL_PROXY_SECRET);
  }

  const nextOpt =
    typeof window === "undefined" && (tags || revalidate !== undefined)
      ? { next: { tags, revalidate } }
      : {};

  const res = await request(`${base()}${path}`, {
    ...rest,
    method,
    headers: h,
    credentials: typeof window !== "undefined" ? "same-origin" : rest.credentials,
    body: json !== undefined ? JSON.stringify(json) : rest.body,
    ...nextOpt,
  } as RequestInit);

  const payload = (await res.json().catch(() => ({}))) as ApiResponse<T> & {
    data?: T;
    error?: ApiError;
  };

  if (!res.ok || payload.error) {
    const err = payload.error ?? { code: "internal_error", message: "request failed" };
    throw new ApiClientError(err.code, err.message, err.fields);
  }
  return payload.data as T;
}
