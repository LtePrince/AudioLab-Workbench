import { test } from "node:test";
import assert from "node:assert/strict";
import { forward } from "@/lib/server/upstream";
import { songFile, submit, release, removeJob } from "@/lib/api/client";

const base = "http://127.0.0.1:18764";
const request = (path: string, init?: RequestInit) =>
  new Request(base + "/api/v1/" + path, init);

test("Every API request goes to the same local AudioLab port", async (t) => {
  const spy = t.mock.method(globalThis, "fetch", async () => Response.json({}));
  const routes = [
    "health",
    "jobs",
    "models/history",
    "training",
    "songs/996_IN/result?view=4k",
  ];

  for (const route of routes) {
    await forward(request(route));
  }

  assert.deepEqual(
    spy.mock.calls.map((call) => call.arguments[0]),
    routes.map((route) => "http://127.0.0.1:18765/api/v1/" + route),
  );
});

test("An offline backend returns 502 without trying another port", async (t) => {
  const spy = t.mock.method(globalThis, "fetch", async () => {
    throw new TypeError("connection refused");
  });

  const response = await forward(request("health"));

  assert.equal(response.status, 502);
  assert.match((await response.json()).detail, /服务未连接/);
  assert.equal(spy.mock.callCount(), 1);
  assert.equal(
    spy.mock.calls[0].arguments[0],
    "http://127.0.0.1:18765/api/v1/health",
  );
});

test("Cross-site writes and unknown routes never reach backend", async (t) => {
  const spy = t.mock.method(
    globalThis,
    "fetch",
    async () => new Response("unexpected"),
  );
  assert.equal(
    (
      await forward(
        request("models/a/publish", {
          method: "POST",
          headers: { origin: "http://elsewhere.test" },
        }),
      )
    ).status,
    403,
  );
  assert.equal(
    (await forward(request("jobs", { headers: { host: "192.168.0.1" } })))
      .status,
    403,
  );
  assert.equal(
    (
      await forward(
        request("jobs", { headers: { "sec-fetch-site": "cross-site" } }),
      )
    ).status,
    403,
  );
  assert.equal((await forward(request("internal"))).status, 404);
  assert.equal(spy.mock.callCount(), 0);
});
test("Audio Range request and partial response are preserved, browser credentials are not forwarded", async (t) => {
  const spy = t.mock.method(
    globalThis,
    "fetch",
    async () =>
      new Response(new Uint8Array([42, 84]), {
        status: 206,
        headers: {
          "Content-Range": "bytes 2-3/10",
          "Accept-Ranges": "bytes",
          "Content-Type": "audio/ogg",
          "Content-Length": "2",
        },
      }),
  );
  const res = await forward(
    request("jobs/hash/audio", {
      headers: { Range: "bytes=2-3", Cookie: "foo", Authorization: "private" },
    }),
  );
  const sent = spy.mock.calls[0].arguments[1] as RequestInit;
  const headers = new Headers(sent.headers);
  assert.equal(headers.get("range"), "bytes=2-3");
  assert.equal(headers.has("cookie"), false);
  assert.equal(headers.has("authorization"), false);
  assert.equal(res.status, 206);
  assert.equal(res.headers.get("content-range"), "bytes 2-3/10");
  assert.equal(res.headers.get("content-length"), "2");
  assert.deepEqual([...new Uint8Array(await res.arrayBuffer())], [42, 84]);
});
test("Multipart body and Origin survive a proxy hop without changing bytes", async (t) => {
  const spy = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ status: "queued" }, { status: 202 }),
  );
  const res = await forward(
    request("jobs", {
      method: "POST",
      body: "binary-test",
      headers: {
        origin: base,
        "content-length": "11",
        "content-type": "multipart/form-data; boundary=x",
      },
    }),
  );
  const sent = spy.mock.calls[0].arguments[1] as RequestInit;
  const h = new Headers(sent.headers);
  assert.equal(h.get("origin"), base);
  assert.equal(h.get("content-length"), "11");
  assert.equal(h.get("content-type"), "multipart/form-data; boundary=x");
  assert.equal(await new Response(sent.body).text(), "binary-test");
  assert.equal(res.status, 202);
});
test("The workbench loads the selected song's audio, BPM and difficulty without creating a job", async (t) => {
  const id = "原曲 #2 + A&B_IN";
  const path = "/api/v1/songs/" + encodeURIComponent(id);
  const signal = new AbortController().signal;
  const bytes = new Uint8Array([21, 42, 84]);
  let type = "";
  const spy = t.mock.method(
    globalThis,
    "fetch",
    async (url: string, options: RequestInit) => {
      assert.equal(options.signal, signal);
      assert.equal(options.method ?? "GET", "GET");
      if (url === path)
        return Response.json({ id, name: "A/B", bpm: 128, difficulty: 13.3 });
      assert.equal(url, path + "/audio");
      return new Response(bytes, { headers: { "Content-Type": type } });
    },
  );
  for (const [mime, extension] of [
    ["audio/ogg", "ogg"],
    ["audio/x-wav", "wav"],
    ["audio/flac", "flac"],
    ["audio/mpeg", "mp3"],
  ]) {
    type = mime;
    const { audio, bpm, difficulty } = await songFile(id, signal);
    assert.equal(audio.name, "A_B." + extension);
    assert.equal(audio.type, mime);
    assert.deepEqual(new Uint8Array(await audio.arrayBuffer()), bytes);
    assert.equal(bpm, 128);
    assert.equal(difficulty, 13.3);
  }
  assert.equal(spy.mock.callCount(), 8);
});

test("A missing chart rating leaves the target blank, while an explicit zero is preserved", async (t) => {
  let rated = false;
  t.mock.method(globalThis, "fetch", async (url: string) =>
    url.endsWith("/audio")
      ? new Response("audio", { headers: { "Content-Type": "audio/ogg" } })
      : Response.json({ name: "Track", difficulty: 0, has_difficulty: rated }),
  );
  const load = () => songFile("example", new AbortController().signal);
  assert.equal((await load()).difficulty, undefined);
  rated = true;
  assert.equal((await load()).difficulty, 0);
});

test("A v1 model never receives a difficulty left over from the selected song or previous model", async (t) => {
  const spy = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ status: "queued" }),
  );
  await submit(
    new File(["abc"], "曲目.ogg"),
    { id: "timing-v1", fixed_density: 1 },
    "",
    "14.7",
  );
  const sent = spy.mock.calls[0].arguments[1] as RequestInit;
  const payload = sent.body as FormData;
  assert.equal(payload.get("density"), "1");
  assert.equal(payload.get("model_id"), "timing-v1");
  assert.equal(payload.has("bpm"), false);
  assert.equal(payload.has("difficulty"), false);
  assert.equal((payload.get("file") as File).name, "曲目.ogg");
});
test("AdaLN inference requires a finite nonnegative target, independent of density and BPM", async (t) => {
  const spy = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ status: "queued" }),
  );
  const file = new File(["abc"], "曲目.ogg");
  const model = {
    id: "ar-conditional",
    config: { model: { difficulty_fusion: "adaln" as const } },
  };
  for (const value of ["", " ", "-0.1", "Infinity", "NaN", "1e39", "1e999"]) {
    await assert.rejects(submit(file, model, "128", value), /目标定数/);
  }
  assert.equal(spy.mock.callCount(), 0);
  for (const value of ["14.7", "0"]) {
    await submit(file, model, "128", value);
    const body = (spy.mock.calls.at(-1)!.arguments[1] as RequestInit)
      .body as FormData;
    assert.equal(body.get("difficulty"), value);
    assert.equal(body.get("density"), "1");
    assert.equal(body.get("bpm"), "128");
  }
});
test("Publication errors surface and deletion accepts 204", async (t) => {
  const spy = t.mock.method(globalThis, "fetch", async (url: string) =>
    url.endsWith("/archive")
      ? Response.json({ detail: "默认模型不能撤下" }, { status: 409 })
      : new Response(null, { status: 204 }),
  );
  await assert.rejects(release("test", "archive"), /默认模型不能撤下/);
  assert.equal(await removeJob("test"), undefined);
  const sent = spy.mock.calls[1].arguments[1] as RequestInit;
  assert.equal(sent.method, "DELETE");
});

test("Phira downloads stream the upstream zip bytes and filename to the browser", async (t) => {
  const name = 'attachment; filename="track.phira.zip"';
  const bytes = new Uint8Array([80, 75, 3, 4]);
  t.mock.method(
    globalThis,
    "fetch",
    async () =>
      new Response(bytes, {
        headers: {
          "content-type": "application/zip",
          "content-length": "4",
          "content-disposition": name,
        },
      }),
  );
  const response = await forward(request("jobs/demo/package"));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-disposition"), name);
  assert.equal(response.headers.get("content-type"), "application/zip");
  assert.equal(response.headers.get("content-length"), "4");
  assert.deepEqual(new Uint8Array(await response.arrayBuffer()), bytes);
});
