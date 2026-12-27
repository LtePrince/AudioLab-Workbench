import type { Run } from "@/types/studio";
import { arms, lfrTrial, stackGroup, type SweepArm } from "./lfr";

export type ScoreAtEpoch = { epoch: number; score: number; f1_25: number };

// The trainer keeps the first checkpoint at a given score. Only compare
// F1@25 and epoch as tiebreakers between configurations, never within one.
function bestWithin(run: Run | undefined, limit: number) {
  let best: ScoreAtEpoch | undefined;
  for (const { epoch, f1_25, f1_50 } of run?.history ?? []) {
    if (epoch > limit || f1_25 == null || f1_50 == null) continue;
    const score = (f1_25 + f1_50) / 2;
    if (
      !best ||
      score > best.score ||
      (score === best.score && epoch < best.epoch)
    ) {
      best = { epoch, score, f1_25 };
    }
  }
  return best;
}

function rank(
  a: { arm: SweepArm; best?: ScoreAtEpoch },
  b: { arm: SweepArm; best?: ScoreAtEpoch },
) {
  if (a.best && b.best) {
    return (
      b.best.score - a.best.score ||
      b.best.f1_25 - a.best.f1_25 ||
      a.best.epoch - b.best.epoch ||
      a.arm.base.localeCompare(b.arm.base)
    );
  }
  return Number(!!b.best) - Number(!!a.best);
}

function trial(run: Run | undefined, limit: number) {
  const best = bestWithin(run, limit);
  const done =
    !!run &&
    !!best &&
    run.epoch >= limit &&
    run.history.length >= limit &&
    (run.status === "stopped" ||
      run.status === "completed" ||
      run.epoch > limit);
  return { run, best, done };
}

function seedMean(seeds: ReturnType<typeof trial>[]) {
  if (!seeds.every((s) => s.done)) return undefined;
  const mean = (field: keyof ScoreAtEpoch) =>
    seeds.reduce((sum, s) => sum + s.best![field], 0) / seeds.length;
  return { score: mean("score"), f1_25: mean("f1_25"), epoch: mean("epoch") };
}

export function compareSweep(runs: Run[]) {
  const byName = new Map(runs.filter(lfrTrial).map((run) => [run.run, run]));
  const primary = arms.map((arm) => ({
    arm,
    ...trial(byName.get(arm.base), 50),
  }));
  // Preserve the same-budget comparison while fresh runs enter the queue.
  const started = primary.filter((r) => r.run && r.run.epoch > 0);
  const limit = started.length
    ? Math.min(50, ...started.map((r) => r.run!.epoch))
    : 0;
  const screening = primary
    .map((r) => ({
      ...r,
      current: r.best,
      best: bestWithin(r.run, limit),
    }))
    .sort(rank);
  const stacks = screening
    .filter(({ arm }) => stackGroup(arm.clock))
    .sort((a, b) => a.arm.clock.stack - b.arm.clock.stack);
  const screened = primary.filter((r) => r.done).length;
  const top = screened === arms.length ? screening.slice(0, 4) : [];
  const retests = top
    .map(({ arm, run }) => {
      const seeds = [run, byName.get(arm.seed73), byName.get(arm.seed101)].map(
        (r) => trial(r, 50),
      );
      return { arm, seeds, best: seedMean(seeds) };
    })
    .sort(rank);
  const confirmed = retests.filter((r) => r.best).length;
  const finalists = confirmed === 4 ? retests.slice(0, 2) : [];
  const long = finalists
    .map(({ arm }) => ({
      arm,
      ...trial(byName.get(arm.base), 500),
    }))
    .sort(rank);
  const winner =
    long.length === 2 &&
    long.every((r) => r.done && r.run?.status === "completed")
      ? long[0]
      : undefined;
  return {
    screening,
    stacks,
    limit,
    screened,
    queued: primary.filter((r) => !r.run).length,
    retests,
    confirmed,
    long,
    winner,
  };
}
