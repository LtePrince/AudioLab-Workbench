"use client";
import { useState } from "react";
import { Split } from "lucide-react";
import type { Run, Score } from "@/types/studio";
import { routeOf } from "@/lib/models/routes";
import {
  arrangementMeasures,
  arrangementStage,
  formatScore,
} from "@/lib/evaluation";

const timing: ReadonlyArray<[keyof Score, string]> = [
  ["f1_25", "起点 F1@25 ms"],
  ["f1_50", "起点 F1@50 ms"],
  ["p_50", "精确率"],
  ["r_50", "召回率"],
  ["ratio", "起点数比"],
  ["tail_10s_recall", "尾段召回"],
  ["gaps_over10s_at_least10ref", "长空段 / 曲"],
];

export function Comparison({ run }: { run: Run }) {
  const [split, select] = useState("");
  const [showBest, setShowBest] = useState(false);
  const stage = arrangementStage(run);
  const route = routeOf(run);
  const screened =
    stage && run.screened_epoch != null ? (run.screened_comparison ?? []) : [];
  const groups = (["val", "oracle", "dev"] as const).filter(
    (s) =>
      run.comparison.some((c) => c.split === s) ||
      screened.some((c) => c.split === s),
  );
  const group = groups.find((g) => g === split) ?? groups[0];
  const candidates = screened.filter((c) => c.split === group);
  const raw = run.comparison.filter((c) => c.split === group);
  const reviewed = group !== "dev" && candidates.length > 0;
  const differs = run.screened_epoch !== run.best_epoch;
  const canSwitch =
    reviewed && differs && raw.length > 0 && run.best_epoch != null;
  const rows = reviewed && !(canSwitch && showBest) ? candidates : raw;
  const candidateScore =
    run.history.find((h) => h.epoch === run.screened_epoch)?.joint_f1 ??
    screened.find(
      (c) =>
        c.split === "val" &&
        c.name === run.architecture + " e" + run.screened_epoch,
    )?.metrics.joint_f1;
  const labels = {
    val: stage ? "预测起点" : "验证集",
    oracle: "真值起点",
    dev: "社区开发集",
  };
  const arranged = stage && group !== "dev";
  const columns: ReadonlyArray<[keyof Score, string]> =
    route && run.stage !== "planner" && group === "val"
      ? [
          ...timing.slice(0, 2),
          ["joint_f1", "单键联合 F1"],
          ["event_f1", "整组事件 F1"],
          ["hold_f1", "长按 F1"],
          ...timing.slice(4),
        ]
      : arranged
        ? group === "oracle"
          ? arrangementMeasures
          : [...arrangementMeasures, ...timing.slice(0, 2)]
        : timing;
  const best = run.status === "completed" && run.best_epoch != null;
  return (
    <section className="card comparison">
      <div className="card-head">
        <h2>
          <Split />
          {route ? "自由生成评测" : "模型对比"}
        </h2>
        {groups.length > 0 && (
          <div className="view-switch" role="group" aria-label="评测条件">
            {groups.map((g) => (
              <button
                key={g}
                aria-pressed={g === group}
                onClick={() => select(g)}
              >
                {labels[g]}
              </button>
            ))}
          </div>
        )}
      </div>
      {canSwitch && (
        <div
          className="view-switch"
          role="group"
          aria-label="对照轮次"
          style={{ marginTop: 12 }}
        >
          <button aria-pressed={!showBest} onClick={() => setShowBest(false)}>
            结构筛查 · 第 {run.screened_epoch} 轮
          </button>
          <button aria-pressed={showBest} onClick={() => setShowBest(true)}>
            联合 F1 最高 · 第 {run.best_epoch} 轮
          </button>
        </div>
      )}
      {!rows.length ? (
        <div className="empty">
          {route
            ? "本批次尚无完整的验证集自由生成报告"
            : "本批次尚未生成对比数据"}
        </div>
      ) : (
        <>
          <div className="table-box">
            <table>
              <thead>
                <tr>
                  <th>模型</th>
                  {columns.map(([key, label]) => (
                    <th key={key}>{label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map(({ name, metrics }) => (
                  <tr key={name}>
                    <th scope="row">{name}</th>
                    {columns.map(([key]) => (
                      <td
                        key={key}
                        className={
                          key === (arranged ? "joint_f1" : "f1_50")
                            ? "focus-score"
                            : ""
                        }
                      >
                        {formatScore(
                          metrics[key],
                          key === "gaps_over10s_at_least10ref" ? 2 : 4,
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="muted">
            {reviewed &&
              (differs ? (
                <>
                  预测起点验证集的联合 F1 最高为第 {run.best_epoch} 轮（
                  {formatScore(run.best_score)}）。 通过结构筛查后，联合 F1
                  最高的候选为第 {run.screened_epoch} 轮（
                  {formatScore(candidateScore)}）。
                  筛查要求四轨覆盖、轨道不均衡度 ≤ 0.25、快速同轨重复率 ≤
                  1%、和弦占比 10% 至 35%、长按占比 4% 至
                  20%，且无非法音符、越界、重叠或长按冲突。
                </>
              ) : (
                <>
                  第 {run.best_epoch} 轮的预测起点联合 F1 最高（
                  {formatScore(run.best_score)}），同时通过结构筛查。
                </>
              ))}
            {route && <>仅列出按默认解码配置完成整套验证集评测的权重。 </>}
            {!route && !reviewed && best && (!stage || group !== "dev") && (
              <>本批次按最佳轮次（第 {run.best_epoch} 轮）评测。</>
            )}
            {stage && group === "val" && (
              <>
                采用节奏前端预测的起点进行整曲编排。起点 F1 反映节奏前端表现。
              </>
            )}
            {group === "oracle" && (
              <>
                使用人工谱面的真值起点，仅评估编排能力。此结果不参与最佳轮次选择。
              </>
            )}
            {arranged && (
              <>
                联合 F1 要求起点相差不超过 50 毫秒，且轨道和键型同时匹配。长按
                F1 还要检查结束时间。
              </>
            )}
            {stage && group === "dev" && (
              <>社区开发集没有四轨编排标注，仅展示起点指标。</>
            )}
            {!route &&
              !stage &&
              run.status === "running" &&
              run.epoch > 0 &&
              group === "val" && <>训练中展示本批次最近一轮验证结果。</>}
            {route && run.stage !== "planner" && (
              <>
                单键联合 F1 要求时间、轨道和键型匹配，整组事件 F1
                还要求同刻动作全部匹配。{" "}
              </>
            )}
            {!arranged && (
              <>
                同刻多押合并为一个起点。精确率与召回率使用 ±50
                毫秒容差，长空段指超过 10 秒、含至少 10
                个参考起点的连续空白。各项取逐曲平均。
              </>
            )}
          </p>
        </>
      )}
    </section>
  );
}
