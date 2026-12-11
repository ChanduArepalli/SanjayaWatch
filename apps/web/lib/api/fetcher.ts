/** The one fetch wrapper. In the browser it goes through the same-origin proxy route; on the
 *  server it calls the API directly. When login arrives, credentials are attached here only. */

import { z } from "zod";

const problemSchema = z.object({
  title: z.string(),
  status: z.number(),
  code: z.string(),
  detail: z.string().optional(),
  request_id: z.string().optional(),
});

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly detail: string | undefined;

  constructor(status: number, code: string, title: string, detail?: string) {
    super(title);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.detail = detail;
  }
}

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

function baseUrl(): string {
  if (typeof window !== "undefined") {
    return "/api/proxy";
  }
  return `${process.env.API_URL ?? "http://127.0.0.1:5800"}/api/v1`;
}

async function send<T>(path: string, init: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${baseUrl()}${path}`, init);
  } catch {
    throw new ApiError(0, "network.unreachable", "The SanjayaWatch API is not reachable");
  }
  if (response.status === 204) {
    return undefined as T;
  }
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const problem = problemSchema.safeParse(payload);
    if (problem.success) {
      throw new ApiError(
        problem.data.status,
        problem.data.code,
        problem.data.title,
        problem.data.detail,
      );
    }
    throw new ApiError(response.status, "http.error", `Request failed (${response.status})`);
  }
  return payload as T;
}

export async function api<T>(path: string, method: Method = "GET", body?: unknown): Promise<T> {
  const init: RequestInit = { method, cache: "no-store" };
  if (body !== undefined) {
    init.body = JSON.stringify(body);
    init.headers = { "Content-Type": "application/json" };
  }
  return send<T>(path, init);
}

/** Multipart upload. The browser sets the Content-Type (with boundary); we never set it. */
export async function apiUpload<T>(path: string, form: FormData): Promise<T> {
  return send<T>(path, { method: "POST", body: form, cache: "no-store" });
}
