import { useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { formatScore } from "@/lib/evaluation";
import { lfrClock, sweepPhase } from "@/lib/models/lfr";
import { compareSweep } from "@/lib/models/lfrSweep";
import type { Run } from "@/types/studio";
import { states } from "./RunProgress";
import { StackComparison } from "./StackComparison";

type Props = {
  runs: Run[];
  active: Run;
  choose: (id: string) => void;
};

const stages = ["初筛", "拼帧对照", "复测", "长训"] as const;

export function LfrComparison({ runs, active, choose }: Props) {
  const phase = sweepPhase(active);
  const [view, change] = useState<(typeof stages)[number]>(phase ?? "初筛");
  if (!phase) return null;
  const {
    screening,
    stacks,
    limit,
    screened,
    queued,
    retests,
    confirmed,
    long,
    winner,
  } = compareSweep(runs);
  const select = (run: Run | undefined, label: string, text: string) =>
    run ? (
      <button
        className="text-link"
        aria-label={label}
        aria-pressed={active.run === run.run}
        onClick={() => choose(run.run)}
      >
        {active.run === run.run && "✓ "}
        {text}
      </button>
    ) : (
      text
    );
  const totals = {
    初筛: `${screened} / ${screening.length}`,
    拼帧对照: `${stacks.filter((row) => row.done).length} / ${stacks.length}`,
    复测: `${confirmed} / 4`,
    长训: `${long.filter((row) => row.done).length} / 2`,
  };

  return (
    <section className="card comparison lfr-comparison">
      <div className="card-head">
        <h2>
          <SlidersHorizontal />
          LFR 参数对照
        </h2>
        <div className="view-switch" role="group" aria-label="LFR 实验阶段">
          {stages.map((stage) => (
            <button
              key={stage}
              aria-pressed={view === stage}
              onClick={() => change(stage)}
            >
              {stage} {totals[stage]}
            </button>
          ))}
        </div>
      </div>
      {view === "初筛" && (
        <>
          <p className="muted">
            S1 的 8 组、S2 的 13 组和 S3 新增的 5 组共用种子 42，排队中 {queued}{" "}
            组。
            {limit
              ? `按已训练各组共同前 ${limit} 轮的最高综合分排序。`
              : "等待首轮验证。"}
            {screening.length} 组都完成 50 轮后，前 4 组进入复测。
          </p>
          <div className="table-box">
            <table>
              <thead>
                <tr>
                  <th>窗长 / 帧移 / 步进 · 拼帧</th>
                  <th>编码步长</th>
                  <th>初筛进度</th>
                  <th>同轮数最高分</th>
                  <th>对应轮次</th>
                  <th>前 50 轮最高分</th>
                </tr>
              </thead>
              <tbody>
                {screening.map(({ arm, run, best, current, done }) => {
                  const timing = lfrClock(arm.clock);
                  return (
                    <tr key={arm.base}>
                      <th scope="row">
                        {select(run, timing.short, timing.compact)}
                      </th>
                      <td>{timing.step} ms</td>
                      <td>
                        {!run
                          ? "排队中"
                          : done
                            ? "初筛完成"
                            : states[run.status]}{" "}
                        · {Math.min(run?.epoch ?? 0, 50)} / 50
                      </td>
                      <td className="focus-score">
                        {formatScore(best?.score)}
                      </td>
                      <td>{best?.epoch ?? "—"}</td>
                      <td>{formatScore(current?.score)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
      {view === "拼帧对照" && (
        <StackComparison
          rows={stacks}
          active={active}
          limit={limit}
          choose={choose}
        />
      )}
      {view === "复测" && (
        <>
          <p className="muted">
            初筛前 4 组用种子 73 和 101 各复测 50 轮。三个种子都完成后，按各自前
            50 轮最高综合分的均值选择前 2 组。
          </p>
          {!retests.length ? (
            <div className="empty">等待 {screening.length} 组初筛完成</div>
          ) : (
            <div className="table-box">
              <table>
                <thead>
                  <tr>
                    <th>窗长 / 帧移 / 步进 · 拼帧</th>
                    <th>种子 42</th>
                    <th>种子 73</th>
                    <th>种子 101</th>
                    <th>三种子均分</th>
                  </tr>
                </thead>
                <tbody>
                  {retests.map(({ arm, seeds, best }) => {
                    const timing = lfrClock(arm.clock);
                    return (
                      <tr key={arm.base}>
                        <th scope="row">{timing.compact}</th>
                        {seeds.map(({ run, best: result, done }, i) => (
                          <td key={i}>
                            {select(
                              run,
                              timing.short + " · 种子 " + [42, 73, 101][i],
                              done
                                ? formatScore(result?.score)
                                : run
                                  ? `${states[run.status]} · ${run.epoch} / 50`
                                  : "排队中",
                            )}
                          </td>
                        ))}
                        <td className="focus-score">
                          {formatScore(best?.score)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
      {view === "长训" && (
        <>
          <p className="muted">
            复测均分前 2 组从种子 42 的第 50 轮继续到 500
            轮。两组完成后，按验证集最高综合分选出最终配置。
          </p>
          {!long.length ? (
            <div className="empty">等待 4 组复测完成</div>
          ) : (
            <div className="table-box">
              <table>
                <thead>
                  <tr>
                    <th>窗长 / 帧移 / 步进 · 拼帧</th>
                    <th>编码步长</th>
                    <th>长训进度</th>
                    <th>全程最高分</th>
                    <th>最佳轮次</th>
                  </tr>
                </thead>
                <tbody>
                  {long.map(({ arm, run, best }) => {
                    const timing = lfrClock(arm.clock);
                    return (
                      <tr key={arm.base}>
                        <th scope="row">
                          {select(run, timing.short, timing.compact)}{" "}
                          {winner?.arm === arm && (
                            <span className="badge">最终入选</span>
                          )}
                        </th>
                        <td>{timing.step} ms</td>
                        <td>
                          {run?.status === "stopped" && run.epoch === 50
                            ? "等待续训"
                            : run && states[run.status]}{" "}
                          · {run?.epoch} / 500
                        </td>
                        <td className="focus-score">
                          {formatScore(best?.score)}
                        </td>
                        <td>{best?.epoch ?? "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
      <p className="muted">
        窗长和帧移按采样点计，步进按 Mel 帧计。综合分取验证集 F1@25 ms 与 F1@50
        ms 的均值。
      </p>
    </section>
  );
}
