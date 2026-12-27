import Link from "next/link";
import {
  Activity,
  Trophy,
  Timer,
  Hourglass,
  Clock3,
  Target,
} from "lucide-react";
import { arrangementStage, stageLabel, formatScore } from "@/lib/evaluation";
import { date } from "@/lib/studio";
import { routeOf } from "@/lib/models/routes";
import {
  lfrTiming,
  lfrTrial,
  retested,
  screened,
  screeningTarget,
  sweepPhase,
} from "@/lib/models/lfr";
import {
  durationLabel,
  latestCheckpoint,
  recentEpochSeconds,
  remainingSeconds,
  trainingLabel,
} from "@/lib/visualization/training";
import type { Run } from "@/types/studio";

export const states = {
  running: "训练中",
  completed: "已完成",
  failed: "失败",
  interrupted: "已中断",
  stopped: "已提前结束",
};

export function RunProgress({
  run,
  disconnected = false,
}: {
  run: Run;
  disconnected?: boolean;
}) {
  const route = routeOf(run);
  const checkpoint = route && latestCheckpoint(run);
  const seconds = recentEpochSeconds(run);
  const stage = arrangementStage(run);
  const trial = lfrTrial(run);
  const target = screeningTarget(run);
  const percent = ((100 * run.epoch) / Math.max(1, target))
    .toFixed(1)
    .replace(/\.0$/, "");
  const running = run.status === "running";
  const remaining = remainingSeconds({ ...run, epochs: target });
  const elapsed = run.started_at
    ? (Date.parse(run.updated_at) - Date.parse(run.started_at)) / 1000
    : null;
  return (
    <>
      <div className="card-head">
        <h2>
          <Activity />
          {route?.title ?? run.architecture} · {run.version}
        </h2>
        <span
          role="status"
          className={
            "status " + (running && disconnected ? "interrupted" : run.status)
          }
        >
          {running
            ? trainingLabel(run, disconnected)
            : screened(run)
              ? "初筛完成"
              : retested(run)
                ? "复测完成"
                : states[run.status]}
        </span>
      </div>
      <div className="run-meta">
        <strong>{run.run}</strong>
        <span>
          {running && !disconnected && "每 5 秒检查更新 · "}更新于{" "}
          {date(run.updated_at)}
        </span>
      </div>
      <div className="progress-row">
        <b>
          {sweepPhase(run) ?? "已完成"} <strong>{run.epoch}</strong> / {target}{" "}
          轮
        </b>
        <progress
          max={target}
          value={run.epoch}
          aria-label="已完成的训练轮数"
        />
        <b>{percent}%</b>
      </div>
      <dl className="run-stats">
        <div>
          <dt>
            <Trophy />
            {route ? "自由生成最佳轮次" : "最佳轮次"}
          </dt>
          <dd>
            {run.best_epoch != null ? "第 " + run.best_epoch + " 轮" : "—"}
          </dd>
        </div>
        <div>
          <dt>
            <Target />
            {stage ? "最佳联合 F1" : "最佳综合分"}
          </dt>
          <dd>{run.best_score?.toFixed(4) ?? "—"}</dd>
        </div>
        <div>
          <dt>
            <Timer />
            近期每轮
          </dt>
          <dd>{seconds != null ? seconds.toFixed(1) + " 秒" : "—"}</dd>
        </div>
        {running ? (
          <div>
            <dt>
              <Hourglass />
              预计剩余
            </dt>
            <dd>
              {disconnected
                ? "—"
                : remaining === 0
                  ? "正在收尾"
                  : durationLabel(remaining)}
            </dd>
          </div>
        ) : (
          <div>
            <dt>
              <Clock3 />
              总历时
            </dt>
            <dd>{durationLabel(elapsed)}</dd>
          </div>
        )}
      </dl>
      <div className="run-facts">
        {run.plan?.device && <span>设备 {run.plan.device}</span>}
        {checkpoint?.model_id && (
          <Link
            className="text-link"
            href={"/models?model=" + encodeURIComponent(checkpoint.model_id)}
          >
            最新权重 E{checkpoint.epoch} ↗
          </Link>
        )}
        {trial && <span>随机种子 {trial.seed}</span>}
        {run.architecture === "AL-Planner4K-LFR" &&
          lfrTiming(run).facts.map((fact) => <span key={fact}>{fact}</span>)}
        {stage ? (
          <>
            <span>{stageLabel[stage]}</span>
            <span>按预测起点的整曲联合 F1 选优</span>
            <span>
              冻结前端起点 F1@50 ms　{formatScore(run.history.at(-1)?.f1_50)}
            </span>
          </>
        ) : (
          <span>
            综合分取{route && "已完成自由生成评测的"}验证集起点 F1@25 ms 和
            F1@50 ms 的均值
          </span>
        )}
        {run.density_weight != null && (
          <span>密度权重 {run.density_weight}</span>
        )}
        {run.updates != null && (
          <span>已更新 {run.updates.toLocaleString("zh-CN")} 步</span>
        )}
        {run.peak_gpu_mib != null && (
          <span>显存峰值 {run.peak_gpu_mib.toFixed(0)} MiB</span>
        )}
      </div>
    </>
  );
}
