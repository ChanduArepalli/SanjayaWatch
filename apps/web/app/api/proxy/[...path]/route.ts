/** Same-origin proxy to the SanjayaWatch API, so the browser never needs the API's address and
 *  the API needs no CORS. Only /api/v1 is reachable through it. */

const API_URL = process.env.API_URL ?? "http://127.0.0.1:5800";
const SAFE_SEGMENT = /^[A-Za-z0-9-]+$/;

type Context = { params: Promise<{ path: string[] }> };

async function forward(request: Request, context: Context): Promise<Response> {
  const { path } = await context.params;
  if (!path.every((segment) => SAFE_SEGMENT.test(segment))) {
    return Response.json(
      { title: "Not found", status: 404, code: "http.not_found" },
      { status: 404 },
    );
  }
  const hasBody = request.method !== "GET" && request.method !== "DELETE";
  const init: RequestInit = { method: request.method, cache: "no-store" };
  if (hasBody) {
    const contentType = request.headers.get("content-type") ?? "application/json";
    if (contentType.startsWith("multipart/form-data")) {
      // Keep the raw body and the boundary intact so file uploads pass through unchanged.
      init.body = await request.arrayBuffer();
      init.headers = { "Content-Type": contentType };
    } else {
      init.body = await request.text();
      init.headers = { "Content-Type": "application/json" };
    }
  }
  const search = new URL(request.url).search;
  try {
    const upstream = await fetch(`${API_URL}/api/v1/${path.join("/")}${search}`, init);
    const headers = new Headers();
    const contentType = upstream.headers.get("content-type");
    if (contentType !== null) {
      headers.set("content-type", contentType);
    }
    const body = upstream.status === 204 ? null : await upstream.text();
    return new Response(body, { status: upstream.status, headers });
  } catch {
    return Response.json(
      {
        title: "The SanjayaWatch API is not reachable",
        status: 502,
        code: "network.unreachable",
      },
      { status: 502 },
    );
  }
}

export { forward as DELETE, forward as GET, forward as PATCH, forward as POST, forward as PUT };
