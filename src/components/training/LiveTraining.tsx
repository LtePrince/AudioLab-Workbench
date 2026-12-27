import Link from "next/link";
import { Activity, ArrowUpRight } from "lucide-react";
import { formatScore } from "@/lib/evaluation";
import { routeOf } from "@/lib/models/routes";
import { date } from "@/lib/studio";
import {
  durationLabel,
  remainingSeconds,
  trainingLabel,
} from "@/lib/visualization/training";
import type { Run } from "@/types/studio";

export function LiveTraining({
  runs,
  disconnected = false,
}: {
  runs: Run[];
  disconnected?: boolean;
}) {
  const active = runs.filter((r) => r.status === "running");
  if (!active.length) return null;
  return (
    <section aria-label="当前训练" className="card live-training">
      {active.map((run) => {
        const last = run.history.at(-1);
        const remaining = remainingSeconds(run);
        return (
          <Link
            key={run.run}
            href={"/training?run=" + encodeURIComponent(run.run)}
          >
            <div className="live-name">
              <Activity size={18} />
              <strong>{routeOf(run)?.title ?? run.architecture}</strong>
              <span
                className={
                  "status " + (disconnected ? "interrupted" : "running")
                }
              >
                {trainingLabel(run, disconnected)}
              </span>
              <small>{run.run}</small>
            </div>
            <div>
              <strong>
                已完成 {run.epoch} / {run.epochs} 轮
              </strong>
              <progress
                aria-label={run.run + " 已完成轮数"}
                value={run.epoch}
                max={run.epochs}
              />
            </div>
            <div>
              <strong>
                训练 {formatScore(last?.loss)}　验证{" "}
                {formatScore(last?.validation?.metrics.step_loss)}
              </strong>
              <small>
                {last ? "第 " + last.epoch + " 轮损失" : "等待首轮数据"}
              </small>
            </div>
            <div>
              <strong>
                {disconnected
                  ? "等待重连"
                  : remaining
                    ? "预计剩余 " + durationLabel(remaining)
                    : "训练记录"}
              </strong>
              <small>更新于 {date(run.updated_at)}</small>
            </div>
            <ArrowUpRight aria-label="查看训练记录" size={18} />
          </Link>
        );
      })}
    </section>
  );
}
