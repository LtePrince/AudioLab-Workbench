import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Curves } from "@/components/training/Curves";
import { RunProgress } from "@/components/training/RunProgress";
import { LiveTraining } from "@/components/training/LiveTraining";
import { Comparison } from "@/components/training/Comparison";
import { runDelay } from "@/hooks/useFeed";
import { LfrComparison } from "@/components/training/LfrComparison";
import {
  durationLabel,
  epochScale,
  recentEpochSeconds,
  remainingSeconds,
  series,
} from "@/lib/visualization/training";
import type { Run } from "@/types/studio";

const run: Run = {
  run: "test-training",
  architecture: "P1",
  version: "v0.1.0",
  status: "running",
  epoch: 500,
  epochs: 1000,
  updated_at: "2026-12-20T03:30:00Z",
  best_score: 0.72175,
  best_epoch: 450,
  epoch_seconds: 10.5,
  comparison: [],
  history: Array.from({ length: 500 }, (_, i) => ({
    epoch: i + 1,
    loss: 0.2 + 0.1 / (i + 1),
    f1_50: 0.725 + 0.025 * Math.sin(i),
  })),
};
test("LFR progress displays the waveform, Mel and encoder clocks separately", () => {
  const render = (r: Run) =>
    renderToStaticMarkup(createElement(RunProgress, { run: r }));
  const lfr = { ...run, architecture: "AL-Planner4K-LFR" };
  assert.doesNotMatch(render(run), /Mel 帧率/);
  assert.match(render(lfr), /窗长 2048 点.*帧移 512 点.*43.07 Hz.*46.44 ms/);
  const trial = render({
    ...lfr,
    audio_config: { win_length: 1024, hop_length: 256, stack: 4, stride: 1 },
  });
  assert.match(trial, /窗长 1024 点.*帧移 256 点.*86.13 Hz.*编码步长 11.61 ms/);
});
test("LFR trials compare only shared epochs and keep late scores separate", () => {
  const trial: Run = {
    ...run,
    architecture: "AL-Planner4K-LFR",
    run: "p1-lfr-s1-w2048-h512-s2",
    epochs: 500,
    epoch: 100,
    best_score: 0.98,
    history: [
      { epoch: 1, loss: 0.4, f1_25: 0.5, f1_50: 0.6 },
      { epoch: 50, loss: 0.2, f1_25: 0.65, f1_50: 0.75 },
      { epoch: 51, loss: 0.1, f1_25: 0.98, f1_50: 0.98 },
    ],
  };
  const other: Run = {
    ...trial,
    run: "p1-lfr-s1-w1024-h256-s4",
    audio_config: { win_length: 1024, hop_length: 256, stack: 4, stride: 4 },
    history: [{ epoch: 1, loss: 0.3, f1_25: 0.56, f1_50: 0.64 }],
    epoch: 1,
    best_score: 0.6,
  };
  const render = (active: Run, second: Run) =>
    renderToStaticMarkup(
      createElement(LfrComparison, {
        runs: [trial, second, run],
        active,
        choose: () => {},
      }),
    );
  const initial = render(other, other);
  assert.match(initial, /共同前 1 轮/);
  assert.match(initial, /0.6000.*0.5500.*0.7000/);
  assert.doesNotMatch(initial, /0.9800/);
  const later = render(other, {
    ...other,
    epoch: 50,
    status: "stopped",
    history: Array.from({ length: 50 }, (_, i) => ({
      ...other.history[0],
      epoch: i + 1,
    })),
  });
  assert.match(later, /共同前 50 轮/);
  assert.match(later, /0.7000.*初筛完成.*50 \/ 50.*0.6000/);
  assert.doesNotMatch(later, /已提前结束/);
  assert.doesNotMatch(later, /100 \/ 500|0.9800/);
  assert.equal(render(run, other), "");
  assert.equal(render({ ...other, run: "p1-lfr-older" }, other), "");
});

test("500-epoch charts retain raw samples with bounded axis labels and one shared best epoch", () => {
  const line = series(run.history, "f1_50")!;
  assert.equal(line.points.length, 500);
  assert.equal(new Set(line.levels).size, 5);
  assert.ok(line.y(0.7) - line.y(0.75) > 0.7);
  const html = renderToStaticMarkup(createElement(Curves, { run }));
  assert.equal(html.match(/<text /g)?.length, 20);
  assert.equal(html.match(/<circle /g)?.length, 2);
  assert.equal(html.match(/<path d="M0 -7/g)?.length, 2);
  assert.match(html, /近 100 轮/);
  assert.match(html, /近 20 轮/);
  assert.match(html, /aria-valuenow="500"/);
});
test("1000-epoch and recent windows map to absolute epochs, including a single sample", () => {
  const history = Array.from({ length: 1000 }, (_, i) => ({
    epoch: i + 1,
    f1_50: 0.75,
    loss: 0.3,
  }));
  for (const n of [1000, 100, 20, 1]) {
    const scale = epochScale(history.slice(-n));
    assert.equal(scale.ticks.length, Math.min(n, 5));
    assert.equal(scale.nearest(-1), 1001 - n);
    assert.equal(scale.nearest(1.2), 1000);
    assert.equal(scale.nearest(scale.x(1000)), 1000);
  }
});
test("Empty, missing, flat and boundary scores keep a valid chart scale", () => {
  assert.equal(series([], "loss"), null);
  assert.equal(series([{ epoch: 3, loss: 0, f1_50: null }], "f1_50"), null);
  for (const value of [0, 0.00001, 0.7249, 0.99999, 1]) {
    const line = series([{ epoch: 1, loss: 0, f1_50: value }], "f1_50")!;
    assert.ok(line.y(value) >= -1e-10 && line.y(value) <= 1 + 1e-10);
    assert.equal(new Set(line.levels).size, 5);
    assert.ok(line.levels.every((x) => Number(x) >= 0 && Number(x) <= 1));
  }
});
test("ETA uses recent epoch time only while training; missing fields remain unknown", () => {
  assert.equal(remainingSeconds(run), 5250);
  assert.equal(durationLabel(remainingSeconds(run)), "1 小时 28 分");
  assert.equal(remainingSeconds({ ...run, status: "completed" }), null);
  assert.equal(remainingSeconds({ ...run, epoch_seconds: null }), null);
  assert.equal(remainingSeconds({ ...run, epoch: 1000 }), 0);
  const html = renderToStaticMarkup(createElement(RunProgress, { run }));
  assert.match(html, /第 450 轮/);
  assert.match(html, /0.7218/);
  assert.match(html, /1 小时 28 分/);
  const old = {
    ...run,
    best_epoch: null,
    best_score: null,
    epoch_seconds: null,
  };
  assert.doesNotMatch(
    renderToStaticMarkup(createElement(RunProgress, { run: old })),
    /NaN|undefined|Infinity/,
  );
});

const ar: Run = {
  ...run,
  run: "ar-4k-eos-v1",
  architecture: "e2e-AR · LFR",
  route: "e2e-AR",
  stage: "ar",
  plan: { device: "cuda:1" },
  epochs: 400,
  epoch: 371,
  updates: 94605,
  best_epoch: 210,
  history: [
    {
      epoch: 370,
      seconds: 94,
      model_id: "checkpoint-370",
      loss: -2.81,
      f1_50: null,
    },
    {
      epoch: 371,
      seconds: 96,
      loss: -3.11,
      f1_50: null,
      validation: { seconds: 4, metrics: { step_loss: -0.12 } },
    },
  ],
};

test("The live card links the active run, keeps stale snapshots distinct, and leaves on completion", () => {
  const completed: Run = {
    ...ar,
    status: "completed",
    run: "done",
    epoch: 400,
  };
  const render = (runs: Run[], disconnected = false) =>
    renderToStaticMarkup(createElement(LiveTraining, { runs, disconnected }));
  assert.equal(runDelay([completed, ar]), 5000);
  assert.equal(runDelay([completed]), 10000);
  assert.equal(render([completed]), "");
  const html = render([completed, ar]);
  assert.match(html, /training\?run=ar-4k-eos-v1/);
  assert.match(html, /正在训练第 372 轮/);
  assert.match(html, /371 \/ 400/);
  assert.match(html, /-3.1100.*-0.1200/);
  assert.doesNotMatch(html, /done/);
  assert.match(render([ar], true), /上次记录.*等待重连/);
  assert.doesNotMatch(render([ar], true), /正在训练|预计剩余/);
  assert.match(render([{ ...ar, epoch: 400 }]), /正在收尾/);
  assert.match(render([{ ...ar, epoch: 0, history: [] }]), /等待首轮数据/);
});

test("Training counts completed epochs and only links real checkpoints; ETA includes validation", () => {
  assert.equal(recentEpochSeconds(ar), 97);
  assert.equal(remainingSeconds(ar), 29 * 97);
  const html = renderToStaticMarkup(createElement(RunProgress, { run: ar }));
  assert.match(html, /正在训练第 372 轮/);
  assert.match(html, /371<\/strong> \/ 400/);
  assert.match(html, /models\?model=checkpoint-370/);
  assert.match(html, /cuda:1/);
  assert.match(html, /94,605/);
  assert.match(html, /97.0 秒/);
  assert.match(html, /47 分/);
  const finished = renderToStaticMarkup(
    createElement(RunProgress, {
      run: { ...ar, epoch: 400, status: "completed" },
    }),
  );
  assert.match(finished, /已完成/);
  assert.doesNotMatch(finished, /正在训练|预计剩余|401 轮/);
});

test("Loss charts include negatives, validation gaps and zero without clipping or inventing scores", () => {
  for (const values of [
    [-3.12, -2.45],
    [-2.8, -2.8],
    [-2, 0, 0.4],
  ]) {
    const rows = values.map((loss, i) => ({ epoch: i + 1, loss, f1_50: null }));
    const line = series(rows, "loss")!;
    for (const value of values)
      assert.ok(line.y(value) >= 0 && line.y(value) <= 1);
  }
  const val = series(ar.history, "validation_loss")!;
  assert.deepEqual(val.points, [{ epoch: 371, value: -0.12 }]);
  assert.ok(val.y(-0.12) >= 0 && val.y(-0.12) <= 1);
  const html = renderToStaticMarkup(createElement(Curves, { run: ar }));
  assert.match(html, /训练损失.*-3.1100/);
  assert.match(html, /验证损失.*-0.1200/);
  assert.match(html, /自由生成/);
  assert.doesNotMatch(html, /NaN|Infinity|最佳轮次/);
  assert.match(
    renderToStaticMarkup(createElement(Comparison, { run: ar })),
    /尚无完整的验证集自由生成报告/,
  );
});
