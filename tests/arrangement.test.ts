import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { Job, Model, Run, Score } from "@/types/studio";
import { playbackKey, sameAudioVersions } from "@/lib/studio";
import { mediaUrl } from "@/lib/api/client";
import { series } from "@/lib/visualization/training";
import { Preview } from "@/components/playback/Preview";
import { NoteLegend } from "@/components/playback/NoteLegend";
import { ModelDetails } from "@/components/models/ModelMetrics";
import { Comparison } from "@/components/training/Comparison";
import { RunProgress } from "@/components/training/RunProgress";
import { Curves } from "@/components/training/Curves";

const a: Job = {
  id: "a",
  filename: "track.ogg",
  model_id: "timing-v1",
  audio_sha256: "a".repeat(64),
  density: 1,
  bpm: 120,
  created_at: "2026-12-01T12:00:00Z",
  status: "completed",
  progress: 1,
  error: null,
  duration: 120,
  note_count: 400,
};
const b: Job = {
  ...a,
  id: "b",
  filename: "renamed.ogg",
  model_id: "arrange",
  audio_sha256: "A".repeat(64),
};
test("Only completed copies with a matching SHA-256 share a playback clock", () => {
  const different = { ...a, id: "different", audio_sha256: "b".repeat(64) };
  const missing = { ...a, id: "missing", audio_sha256: null };
  const notReady = { ...a, id: "running", status: "running" as const };
  const bad = { ...a, id: "bad", audio_sha256: "x".repeat(64) };
  assert.equal(playbackKey(a), playbackKey(b));
  for (const item of [different, missing, notReady, bad])
    assert.notEqual(playbackKey(item), playbackKey(a));
  assert.deepEqual(
    sameAudioVersions(a, [a, b, different, missing, notReady, bad]),
    [a, b],
  );
  assert.deepEqual(
    sameAudioVersions(missing, [missing, { ...missing, id: "other" }]),
    [],
  );
});
test("Preview lists the default falling view before the horizontal view", () => {
  const html = renderToStaticMarkup(createElement(Preview, { job: a }));
  assert.match(html, /aria-pressed="true">下落<\/button>/);
  assert.match(html, /aria-pressed="false">横向<\/button>/);
  assert.ok(html.indexOf(">下落</button>") < html.indexOf(">横向</button>"));
  assert.doesNotMatch(html, /横向预览范围/);
});
test("The key legend counts simultaneous notes independently of their lane", () => {
  const html = renderToStaticMarkup(
    createElement(NoteLegend, {
      notes: [
        { time: 1, end: 1, type: "tap", lane: 0 },
        { time: 1, end: 1, type: "tap", lane: 2 },
        { time: 2, end: 2, type: "drag", lane: 0 },
        { time: 3, end: 4, type: "hold", lane: 2 },
      ],
    }),
  );
  for (const [name, count] of Object.entries({
    Tap: 2,
    Drag: 1,
    Flick: 0,
    Hold: 1,
  })) {
    assert.ok(html.includes(name + " <b>" + count + "</b>"));
  }
});
test("Preview offers JSON and Phira downloads for the selected job, with an optional comparison picker", () => {
  const render = (jobs: Job[]) =>
    renderToStaticMarkup(
      createElement(Preview, { job: b, jobs, onSelect: () => {} }),
    );
  const html = render([a, b]);
  assert.match(html, /href="\/api\/v1\/jobs\/b\/package"/);
  assert.match(html, /href="\/api\/v1\/jobs\/b\/chart"/);
  assert.match(html, /切换同音源谱面/);
  assert.doesNotMatch(render([b]), /切换同音源谱面/);
  assert.equal(mediaUrl("a/b", "package"), "/api/v1/jobs/a%2Fb/package");
});

const score: Score = {
  f1_25: 0.71,
  f1_50: 0.751,
  p_50: 0.7,
  r_50: 0.71,
  ratio: 1,
  tail_10s_recall: 0.69,
  gaps_over10s_at_least10ref: 0,
  joint_f1: 0.32,
  lane_f1: 0.48,
  type_f1: 0.54,
  hold_f1: 0,
};
const model: Model = {
  id: "arrange",
  run: "trial",
  architecture: "AL-Arrange4K",
  version: "v0.3.0",
  epoch: 3,
  sha256: "a".repeat(64),
  status: "published",
  available: true,
  is_default: false,
  metrics: score,
};
const run: Run = {
  run: model.run,
  architecture: model.architecture,
  version: model.version,
  stage: "P2",
  status: "running",
  epoch: 4,
  epochs: 10,
  best_epoch: 3,
  best_score: 0.32,
  updated_at: "2026-12-20T03:30:00Z",
  history: [1, 2, 3, 4].map((epoch) => ({
    epoch,
    loss: 1 / epoch,
    f1_50: 0.751,
    joint_f1: epoch === 3 ? 0.32 : null,
  })),
  comparison: [],
};
test("Joint F1 retains sparse evaluations and never substitutes the frozen onset F1", () => {
  const line = series(run.history, "joint_f1")!;
  assert.deepEqual(line.points, [{ epoch: 3, value: 0.32 }]);
  const html = renderToStaticMarkup(createElement(Curves, { run }));
  assert.match(html, /整曲联合 F1/);
  assert.match(html, /0.3200/);
  assert.doesNotMatch(html, /0.7510/);
  const progress = renderToStaticMarkup(createElement(RunProgress, { run }));
  assert.match(progress, /最佳联合 F1/);
  assert.match(progress, /冻结前端起点 F1@50 ms/);
  assert.doesNotMatch(progress, /综合分/);
  const p1 = {
    ...run,
    stage: "P1" as const,
    architecture: "AL-Planner4K",
    status: "stopped" as const,
  };
  const stopped = renderToStaticMarkup(createElement(RunProgress, { run: p1 }));
  assert.match(stopped, /已提前结束/);
  assert.match(stopped, /综合分/);
  assert.doesNotMatch(stopped, /预计剩余/);
});
test("Comparison separates predicted, oracle, and timing-only community evaluations", () => {
  function render(split: "val" | "oracle" | "dev") {
    const instance = {
      ...run,
      comparison: [{ split, name: "test", metrics: score }],
    };
    return renderToStaticMarkup(createElement(Comparison, { run: instance }));
  }
  assert.match(render("val"), /预测起点/);
  assert.match(render("val"), /轨道 F1/);
  assert.match(render("oracle"), /真值起点/);
  assert.doesNotMatch(render("oracle"), /起点 F1@/);
  assert.match(render("dev"), /社区开发集/);
  assert.doesNotMatch(render("dev"), /联合 F1|轨道 F1|长按 F1/);
});
test("Model details distinguish planner and full-chart validation, absent scores and zero", () => {
  const details = (stage: string) =>
    renderToStaticMarkup(
      createElement(ModelDetails, {
        model: {
          ...model,
          route: stage === "ar" ? "e2e-AR" : "two-stage",
          stage,
          architecture:
            stage === "ar" ? "e2e-AR · LFR" : "two-stage · LFR · " + stage,
          metrics: { ...score, type_f1: null },
        },
      }),
    );
  assert.match(details("planner"), /起点 F1/);
  assert.doesNotMatch(details("planner"), /联合 F1|整曲评测/);
  for (const stage of ["joint", "arranger", "ar"]) {
    const html = details(stage);
    assert.match(html, /验证集 · 自由生成/);
    assert.match(html, /联合 F1<\/dt><dd>0.3200/);
    assert.match(html, /键型 F1<\/dt><dd>—/);
    assert.match(html, /长按 F1<\/dt><dd>0.0000/);
  }
});
test("The screened comparison defaults to eligible rows; the raw chart keeps the unfiltered best", () => {
  const instance: Run = {
    ...run,
    status: "completed",
    screened_epoch: 4,
    history: run.history.map((h) =>
      h.epoch === 4 ? { ...h, joint_f1: 0.295 } : h,
    ),
    comparison: [{ name: "raw-epoch", split: "val", metrics: score }],
    screened_comparison: [
      {
        name: "screened-epoch",
        split: "val",
        metrics: { ...score, joint_f1: 0.295 },
      },
    ],
  };
  const render = (r: Run) =>
    renderToStaticMarkup(createElement(Comparison, { run: r }));
  const html = render(instance);
  assert.match(html, /screened-epoch/);
  assert.doesNotMatch(html, /raw-epoch/);
  assert.match(html, /第 3 轮（0.3200）/);
  assert.match(html, /第 4 轮（0.2950）/);
  assert.match(html, /四轨覆盖/);
  assert.match(
    renderToStaticMarkup(createElement(RunProgress, { run: instance })),
    /第 3 轮/,
  );
  assert.match(render({ ...instance, screened_comparison: null }), /raw-epoch/);
  const same = render({
    ...instance,
    screened_epoch: 3,
    screened_comparison: instance.comparison,
  });
  assert.match(same, /同时通过结构筛查/);
  assert.doesNotMatch(same, /对照轮次/);
});
