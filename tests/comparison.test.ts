import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Preview } from "@/components/playback/Preview";
import type { Job, Song } from "@/types/studio";

const song: Song = {
  id: "original",
  name: "Test",
  composer: "Composer",
  charter: "Charter",
  bpm: 145,
  offset: 0,
  level: "IN",
  difficulty: 14.8,
  has_cover: true,
  duration: 131,
  note_count: 786,
  tags: [],
  audio_sha256: "a".repeat(64),
};
const job: Job = {
  id: "inference",
  filename: "renamed.ogg",
  model_id: "4k",
  audio_sha256: song.audio_sha256.toUpperCase(),
  bpm: 120,
  status: "completed",
  progress: 1,
  error: null,
  density: 1,
  duration: song.duration,
  note_count: 824,
  created_at: "2026-12-01T12:00:00Z",
};
function render(props: Parameters<typeof Preview>[0]) {
  return renderToStaticMarkup(createElement(Preview, props));
}
test("Original preview uses local media, labels the projection and omits job exports", () => {
  const html = render({ song });
  assert.match(html, /\/songs\/original\/audio/);
  assert.match(html, /\/songs\/original\/cover/);
  assert.match(html, /原谱 · IN 14\.8 · 4K 投影/);
  assert.match(html, /786 音符/);
  assert.doesNotMatch(html, /\/jobs\/|原谱对照|同曲对比|下载谱面/);
});
test("Matching inference keeps the job audio and starts with the reference hidden", () => {
  const html = render({ job, song });
  assert.equal(html.match(/<audio\b/g)?.length, 1);
  assert.match(html, /\/jobs\/inference\/audio/);
  assert.match(html, /\/jobs\/inference\/package/);
  assert.match(html, /\/songs\/original\/cover/);
  assert.match(html, /aria-expanded="false"/);
  assert.match(html, /显示原谱对照/);
  assert.doesNotMatch(html, /同曲对比|chart-pair|\/songs\/original\/audio/);
});
test("Comparisons distinguish target difficulty from original chart metadata", () => {
  const conditioned = { ...job, id: "conditioned", difficulty: 15.1 };
  const html = render({
    job: conditioned,
    song,
    jobs: [job, conditioned],
    onSelect: () => {},
  });
  assert.match(html, /目标定数 15\.1/);
  assert.doesNotMatch(html, /目标定数 14\.8/);
  assert.match(html, /1\.00×/);
  assert.match(render({ job: { ...job, difficulty: 0 } }), /目标定数 0/);
});
test("Comparison cannot pair different audio by title or play the reference for a pending job", () => {
  const renamed = { ...job, filename: song.name + ".ogg" };
  for (const digest of [null, "b".repeat(64)]) {
    const html = render({ job: { ...renamed, audio_sha256: digest }, song });
    assert.doesNotMatch(html, /原谱对照|\/songs\/original/);
  }
  const pending = render({ job: { ...job, status: "running" }, song });
  assert.match(pending, /正在生成/);
  assert.doesNotMatch(pending, /原谱对照|<audio\b/);
});
