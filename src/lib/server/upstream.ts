const backendOrigin = "http://127.0.0.1:18765";
const localHost = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i;
const permitted = /^\/api\/v1\/(health|jobs|models|training|songs)(\/[^/]+)*$/;

function copy(headers: Headers, allow: string[]) {
  const out = new Headers();
  for (const name of allow) {
    const value = headers.get(name);
    if (value !== null) out.set(name, value);
  }
  return out;
}

/** Stream audio ranges and multipart uploads to the single local AudioLab service. */
export async function forward(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const host = request.headers.get("host") || url.host;
  const origin = request.headers.get("origin");
  if (
    !localHost.test(host) ||
    (origin && origin !== url.protocol + "//" + host) ||
    request.headers.get("sec-fetch-site") === "cross-site"
  ) {
    return Response.json({ detail: "仅允许本机工作台访问" }, { status: 403 });
  }
  if (!permitted.test(url.pathname)) return new Response(null, { status: 404 });
  try {
    const headers = copy(request.headers, [
      "accept",
      "content-type",
      "content-length",
      "range",
      "if-range",
      "origin",
      "if-none-match",
      "if-modified-since",
    ]);
    headers.set("accept-encoding", "identity");
    const init: RequestInit & { duplex?: "half" } = {
      method: request.method,
      cache: "no-store",
      headers,
      redirect: "manual",
      signal: request.signal,
    };
    if (request.method === "POST" && request.body) {
      init.body = request.body;
      init.duplex = "half";
    }
    const upstream = await fetch(
      backendOrigin + url.pathname + url.search,
      init,
    );
    const response = copy(upstream.headers, [
      "content-type",
      "content-length",
      "content-disposition",
      "content-range",
      "accept-ranges",
      "etag",
      "last-modified",
      "retry-after",
    ]);
    if (upstream.headers.has("content-encoding"))
      response.delete("content-length");
    response.set("cache-control", "private, no-store");
    response.set("x-content-type-options", "nosniff");
    return new Response(upstream.body, {
      status: upstream.status,
      headers: response,
    });
  } catch {
    if (request.signal.aborted) return new Response(null, { status: 499 });
    return Response.json(
      { detail: "本机推理服务未连接，请检查 FastAPI 进程。" },
      { status: 502 },
    );
  }
}
