import { test } from "node:test";
import assert from "node:assert/strict";
import { type Song, type Job } from "@/types/studio";
import {
  defaultFilters,
  filterEntries,
  matchOriginal,
  readFilters,
  readSongId,
  readSongSegment,
  rangeError,
  libraryQuery,
  songDetailPath,
  type Filters,
  type Entry,
} from "@/lib/library";
import { songMediaUrl } from "@/lib/api/client";

const song: Song = {
  id: "253c107a59aae0c7e027",
  name: "Eltaw",
  level: "IN",
  difficulty: 14.8,
  composer: "Fl00t",
  charter: "JKy",
  bpm: 193,
  offset: 0,
  duration: 135.55,
  note_count: 855,
  audio_sha256: "b".repeat(64),
  tags: ["高速", "交互", "中密度"],
  has_cover: true,
};
const second: Song = {
  ...song,
  id: "002",
  name: "CROSS†SOUL",
  composer: "HyuN feat. Syepias",
  charter: "Test",
  difficulty: 16.4,
  bpm: 200,
  tags: ["高速", "高密度"],
  audio_sha256: "a".repeat(64),
};
const job: Job = {
  id: "job",
  filename: "renamed.ogg",
  audio_sha256: song.audio_sha256.toUpperCase(),
  model_id: "p2-4k-e160",
  status: "completed",
  density: 1,
  progress: 1,
  error: null,
  bpm: 120,
  duration: song.duration,
  note_count: 915,
  created_at: "2026-12-01T12:00:00Z",
};
const originals: Entry[] = [{ song }, { song: second }];
const filtered = (changes: Partial<Filters>, entries = originals) =>
  filterEntries(entries, { ...defaultFilters, ...changes });

test("Song links keep catalog IDs intact from the library to the workbench", () => {
  for (const id of [
    "Aphasia_IN",
    "996_IN",
    "原曲 #2 + A&B? 100%_IN",
    "a%23b_IN",
  ]) {
    const url = new URL(songDetailPath(id) + "?page=2", "http://localhost");
    assert.equal(readSongSegment(url.pathname.split("/").at(-1)!), id);
    assert.equal(url.search, "?page=2");
    const params = new URLSearchParams({ song: id });
    assert.equal(
      readSongId(new URLSearchParams(params.toString()).get("song")),
      id,
    );
  }
  for (const segment of ["%", "%2F", "%2e%2e", "a%5Cb"])
    assert.equal(readSongSegment(segment), undefined);
  for (const id of [
    undefined,
    ["a", "b"],
    "",
    " ",
    ".",
    "..",
    "a/b",
    "a\\b",
    "\0",
  ])
    assert.equal(readSongId(id), undefined);
});

test("Catalog search accepts normalized names, composers, charters and combinations of terms", () => {
  for (const q of ["Ｅｌｔａｗ", "fl00T jky", "eltaw #交互", "JKy 高速"])
    assert.deepEqual(filtered({ q }), [{ song }]);
  assert.deepEqual(filtered({ q: "crosssoul" }), [{ song: second }]);
  assert.equal(filtered({ q: "交互 HyuN" }).length, 0);
});
test("Difficulty and BPM filters include both boundaries and accept decimal ranges", () => {
  assert.deepEqual(filtered({ min: "14.8", max: "14.8", bpmMax: "193" }), [
    { song },
  ]);
  assert.deepEqual(filtered({ q: "14.8" }), [{ song }]);
  assert.deepEqual(filtered({ q: "14.8~16.4" }), originals);
  assert.deepEqual(filtered({ min: "15", bpmMin: "200" }), [{ song: second }]);
  assert.ok(rangeError({ ...defaultFilters, min: "15", max: "12" }));
  assert.ok(rangeError({ ...defaultFilters, bpmMin: "150", bpmMax: "110" }));
});
test("Tags support intersection and union, and sorting leaves source order intact", () => {
  const tags = ["交互", "高速"];
  assert.deepEqual(filtered({ tags }), [{ song }]);
  assert.deepEqual(filtered({ tags, any: true }), originals);
  assert.deepEqual(filtered({ sort: "desc" }), [{ song: second }, { song }]);
  assert.equal(originals[0].song, song);
});
test("Inference uses an exact audio match for song-specific filters but retains unmatched local files", () => {
  assert.equal(matchOriginal(job, [second, song]), song);
  assert.equal(
    matchOriginal({ ...job, filename: "Eltaw.ogg", audio_sha256: null }, [
      song,
    ]),
    undefined,
  );
  const linked = { song, job };
  const other = {
    job: { ...job, id: "other", filename: "demo.wav", audio_sha256: null },
  };
  const rows = [linked, other];
  assert.deepEqual(
    filtered({ q: "p2 elta", bpmMin: "190", tags: ["交互"] }, rows),
    [linked],
  );
  assert.deepEqual(filtered({ q: "demo" }, rows), [other]);
  assert.deepEqual(filtered({ status: "running" }, rows), []);
  assert.deepEqual(filtered({ min: "7" }, rows), [linked]);
});
test("List URL restores filters and page, and handles invalid values", () => {
  const f = {
    ...defaultFilters,
    q: "A+B & ×",
    tags: ["高速", "低速"],
    any: true,
    page: 2,
    status: "completed",
    min: "9.9",
    sort: "desc",
  };
  const qs = libraryQuery("jobs", f);
  assert.equal(new URLSearchParams(qs).get("tab"), "jobs");
  assert.deepEqual(readFilters(new URLSearchParams(qs)), f);
  assert.equal(libraryQuery("songs", defaultFilters), "");
  assert.equal(readFilters(new URLSearchParams("page=-1")).page, 1);
  assert.equal(
    songMediaUrl("a/b", "illustration"),
    "/api/v1/songs/a%2Fb/illustration",
  );
});
