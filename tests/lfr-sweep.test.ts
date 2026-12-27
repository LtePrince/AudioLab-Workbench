import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { LfrComparison } from "@/components/training/LfrComparison";
import { RunProgress } from "@/components/training/RunProgress";
import { StackComparison } from "@/components/training/StackComparison";
import {
  arms,
  lfrTiming,
  screeningRun,
  screeningTarget,
  sweepPhase,
} from "@/lib/models/lfr";
import { compareSweep } from "@/lib/models/lfrSweep";
import type { Run } from "@/types/studio";

function trial(run: string, score: number, epoch = 50): Run {
  return {
    run,
    architecture: "AL-Planner4K-LFR",
    version: "v0.1.0",
    epoch,
    epochs: 500,
    updated_at: "2026-12-21T00:00:00Z",
    status: epoch === 50 ? "stopped" : epoch === 500 ? "completed" : "running",
    best_score: score,
    best_epoch: 1,
    comparison: [],
    history: Array.from({ length: epoch }, (_, i) => ({
      epoch: i + 1,
      loss: 0.1,
      f1_25: score,
      f1_50: score,
    })),
  };
}

function render(runs: Run[], active: Run) {
  return renderToStaticMarkup(
    createElement(LfrComparison, { runs, active, choose: () => {} }),
  );
}

test("The original S1 and S2 IDs stay selectable and five new S3 widths join the queue", () => {
  assert.equal(new Set(arms.map((a) => a.base)).size, 26);
  assert.equal(
    new Set(
      arms.map((a) => JSON.stringify(a.clock, Object.keys(a.clock).sort())),
    ).size,
    26,
  );
  assert.equal(
    arms.slice(0, 21).filter((a) => a.base.startsWith("p1-lfr-s2-")).length,
    13,
  );
  assert.deepEqual(
    arms.slice(21).map((a) => a.clock.stack),
    [1, 2, 3, 6, 8],
  );
  const s1 = arms.filter((a) => a.base.startsWith("p1-lfr-s1-"));
  assert.equal(s1.length, 8);
  assert.ok(s1.every((a) => a.seed73.startsWith("p1-lfr-s2-")));
  const active = trial("p1-lfr-s1-w2048-h512-s2", 0.72, 32);
  const html = render([active], active);
  assert.match(html, /排队中 25 组/);
  assert.equal((html.match(/<tr>/g) ?? []).length, 27);
  assert.match(html, /拼帧对照 0 \/ 6/);
  assert.match(html, /aria-pressed="true">✓ 2048 \/ 512 \/ 2/);
  assert.match(html, /512 \/ 128 \/ 2.*11.61 ms.*排队中/);
  assert.match(html, /训练中 · 32 \/ 50/);
  assert.equal(
    screeningRun(trial("p1-lfr-s2-w512-h256-s2-seed73", 0.95)),
    false,
  );
  assert.equal(render([active], trial("p1-lfr-s2-probe", 0.99)), "");
});

test("A–F compare the six widths on the same clock without cloning D", () => {
  const d = trial("p1-lfr-s1-w2048-h512-s1", 0.72);
  const a = trial("p1-lfr-s3-w2048-h512-s1-m1", 0.71, 12);
  const f = trial("p1-lfr-s3-w2048-h512-s1-m8-seed73", 0.99);
  const { stacks, limit } = compareSweep([d, a, f]);
  assert.equal(limit, 12);
  assert.deepEqual(
    stacks.map((r) => r.arm.clock.stack),
    [1, 2, 3, 4, 6, 8],
  );
  assert.equal(stacks[3].arm.base, d.run);
  assert.equal(stacks[3].arm.seed73, "p1-lfr-s2-w2048-h512-s1-seed73");
  assert.equal(stacks[5].arm.seed73, f.run);
  assert.equal(stacks[5].run, undefined);
  assert.equal(sweepPhase(f), "复测");
  assert.match(lfrTiming(f).title, /F 8 帧拼接.*种子 73/);
  const markup = renderToStaticMarkup(
    createElement(StackComparison, {
      rows: stacks,
      limit,
      active: d,
      choose: () => {},
    }),
  );
  assert.equal((markup.match(/<tr>/g) ?? []).length, 7);
  assert.match(markup, /A · 1 帧.*128 维.*33,024.*训练中 · 12 \/ 50/);
  assert.match(markup, /✓ D · 4 帧.*512 维.*131,328.*初筛完成/);
  assert.match(markup, /F · 8 帧.*1024 维.*262,400.*排队中/);
  assert.doesNotMatch(markup, /0.9900|NaN|undefined/);
  const primary = render([d, a, f], a);
  assert.match(primary, /✓ 2048 \/ 512 \/ 1 · A 1 帧/);
  assert.match(primary, /2048 \/ 512 \/ 1 · F 8 帧/);
});

test("The first 50 epochs are ranked independently of later training and additional seeds", () => {
  const runs = arms.map((a, i) => trial(a.base, 0.9 - i * 0.01));
  runs[0].history[1] = { epoch: 2, loss: 0.1, f1_25: 0.95, f1_50: 0.85 };
  const tie = trial(arms[0].base, 0.75);
  tie.history[1] = { epoch: 2, loss: 0.1, f1_25: 0.8, f1_50: 0.7 };
  assert.equal(compareSweep([tie]).screening[0].best?.epoch, 1);
  const late = trial(arms[5].base, 0.85, 500);
  late.history[499] = { epoch: 500, loss: 0.1, f1_25: 1, f1_50: 1 };
  runs[5] = late;
  const repeat = trial(arms[20].seed73, 0.99);
  const result = compareSweep([...runs, repeat]);
  assert.equal(result.screened, 26);
  assert.equal(result.screening[0].arm.base, arms[0].base);
  assert.equal(result.limit, 50);
  assert.equal(result.retests.length, 4);
  assert.equal(result.confirmed, 0);
  assert.equal(result.long.length, 0);
  assert.equal(result.winner, undefined);
  runs[25].status = "running";
  assert.equal(compareSweep(runs).retests.length, 0);
});

test("Retests bind S2 and S3 seeds to their original arms, and only completed finalists can win", () => {
  const original = arms.find((a) => a.base === "p1-lfr-s1-w1024-h512-s2")!;
  const top = [original, arms[21], ...arms.slice(0, 2)];
  const runs = arms.map((a) => trial(a.base, top.includes(a) ? 0.8 : 0.1));
  const repeats = top.flatMap((a, i) => [
    trial(a.seed73, 0.9 - i * 0.12),
    trial(a.seed101, 0.7 - i * 0.12),
  ]);
  const partial = compareSweep([...runs, ...repeats.slice(0, 7)]);
  assert.equal(partial.confirmed, 3);
  assert.equal(partial.long.length, 0);
  assert.ok(partial.retests.some((r) => !r.best));
  assert.equal(sweepPhase(repeats[0]), "复测");
  assert.equal(screeningTarget(repeats[0]), 50);
  assert.match(lfrTiming(repeats[0]).title, /窗 1024.*复测种子 73/);
  const tag = renderToStaticMarkup(
    createElement(RunProgress, { run: repeats[0] }),
  );
  assert.match(tag, /复测完成.*随机种子 73/);
  const complete = [...runs, ...repeats];
  const html = render(complete, repeats[0]);
  assert.match(html, /三种子均分/);
  assert.match(html, /种子 73" aria-pressed="true">✓ 0.9000/);
  assert.deepEqual(
    compareSweep(complete)
      .long.map((r) => r.arm.base)
      .sort(),
    top
      .slice(0, 2)
      .map((a) => a.base)
      .sort(),
  );
  const finalists = top.slice(0, 2).map((a, i) => {
    const full = trial(a.base, 0.8, 500);
    full.history[499] = {
      epoch: 500,
      loss: 0.1,
      f1_25: 0.85 + i * 0.05,
      f1_50: 0.95,
    };
    return full;
  });
  assert.equal(compareSweep([...complete, finalists[0]]).winner, undefined);
  const final = compareSweep([...complete, ...finalists]);
  assert.equal(final.winner?.run?.run, finalists[1].run);
  assert.equal(final.winner?.best?.epoch, 500);
  assert.match(render([...complete, ...finalists], finalists[1]), /最终入选/);
});
