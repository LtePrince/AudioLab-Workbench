import type { Run } from "@/types/studio";

export type Metric =
  "loss" | "validation_loss" | "f1_25" | "f1_50" | "joint_f1";
type History = Run["history"];

export function recentEpochSeconds(
  run: Pick<Run, "history" | "epoch_seconds">,
) {
  const totals = run.history.slice(-10).flatMap((row) => {
    if (row.seconds == null || row.seconds <= 0) return [];
    const seconds = row.seconds + (row.validation?.seconds ?? 0);
    return Number.isFinite(seconds) && seconds > 0 ? [seconds] : [];
  });
  if (totals.length) return totals.reduce((a, b) => a + b, 0) / totals.length;
  return run.epoch_seconds ?? null;
}

export function latestCheckpoint(run: Run) {
  return run.history.findLast((row) => row.model_id);
}

export function trainingLabel(run: Run, disconnected = false) {
  if (disconnected) return "上次记录";
  return run.epoch < run.epochs
    ? "正在训练第 " + (run.epoch + 1) + " 轮"
    : "正在收尾";
}

export function remainingSeconds(
  run: Pick<Run, "status" | "epochs" | "epoch" | "epoch_seconds" | "history">,
) {
  const seconds = recentEpochSeconds(run);
  if (
    run.status !== "running" ||
    !seconds ||
    !Number.isFinite(seconds) ||
    seconds <= 0
  )
    return null;
  return Math.max(0, run.epochs - run.epoch) * seconds;
}

export function durationLabel(seconds: number | null) {
  if (seconds === null || seconds < 0 || !Number.isFinite(seconds)) return "—";
  if (seconds < 60) return Math.ceil(seconds) + " 秒";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return minutes + " 分";
  return (
    Math.floor(minutes / 60) +
    " 小时" +
    (minutes % 60 ? " " + (minutes % 60) + " 分" : "")
  );
}

/** Keep full-resolution samples. Round only axis labels, with a small margin around each series. */
export function series(history: History, metric: Metric) {
  const points = history.flatMap((h) => {
    const value =
      metric === "validation_loss"
        ? h.validation?.metrics.step_loss
        : h[metric];
    return value != null && Number.isFinite(value)
      ? [{ epoch: h.epoch, value }]
      : [];
  });
  if (!points.length) return null;
  const values = points.map((p) => p.value);
  const low = Math.min(...values);
  const high = Math.max(...values);
  const loss = metric === "loss" || metric === "validation_loss";
  const cap = loss ? Infinity : 1;
  const gap = Math.max(0.001, (high - low) * 1.2);
  const digits = gap >= 0.2 ? 2 : gap >= 0.025 ? 3 : 4;
  const precision = 10 ** digits;
  const step = Math.min(cap / 4, Math.ceil((gap * precision) / 4) / precision);
  const bottom = Math.min(
    cap - 4 * step,
    Math.max(
      loss ? -Infinity : 0,
      Math.floor(((low + high) / 2 - 2 * step) * precision) / precision,
    ),
  );
  const levels = Array.from({ length: 5 }, (_, i) =>
    (bottom + step * i).toFixed(digits),
  );
  const y = (value: number) => 1 - (value - bottom) / (step * 4);
  return { points, levels, y };
}

export function epochScale(history: History) {
  const start = history[0]?.epoch ?? 0;
  const end = history.at(-1)?.epoch ?? start;
  const count = Math.min(5, end - start + 1);
  const ticks = Array.from(
    { length: count },
    (_, i) => start + Math.round(((end - start) * i) / Math.max(1, count - 1)),
  );
  const x = (epoch: number) =>
    start === end ? 0.5 : (epoch - start) / (end - start);
  function nearest(fraction: number) {
    const target = start + Math.max(0, Math.min(1, fraction)) * (end - start);
    return history.reduce(
      (a, b) =>
        Math.abs(a.epoch - target) < Math.abs(b.epoch - target) ? a : b,
      history[0],
    )?.epoch;
  }
  return { start, end, ticks, x, nearest };
}
