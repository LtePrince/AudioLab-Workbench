import { formatScore } from "@/lib/evaluation";
import { lfrClock } from "@/lib/models/lfr";
import type { compareSweep } from "@/lib/models/lfrSweep";
import type { Run } from "@/types/studio";
import { states } from "./RunProgress";

type Props = {
  rows: ReturnType<typeof compareSweep>["stacks"];
  active: Run;
  limit: number;
  choose: (id: string) => void;
};

export function StackComparison({ rows, active, limit, choose }: Props) {
  return (
    <>
      <p className="muted">
        固定窗长 2048 点、帧移 512 点，每次步进 1 帧（23.22 ms）。D 组沿用 S1 的
        4 帧基线。 投影输入随拼帧数变化，输出固定为 256 维，参数量含偏置。
      </p>
      <div className="table-box">
        <table>
          <thead>
            <tr>
              <th>组别 · 拼帧</th>
              <th>投影输入</th>
              <th>投影参数量</th>
              <th>初筛进度</th>
              <th>{limit ? `共同前 ${limit} 轮最高分` : "同轮数最高分"}</th>
              <th>前 50 轮最高分</th>
              <th>对应轮次</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ arm, run, best, current, done }) => {
              const timing = lfrClock(arm.clock);
              const label = `${timing.group} · ${arm.clock.stack} 帧`;
              return (
                <tr key={arm.base}>
                  <th scope="row">
                    {run ? (
                      <button
                        className="text-link"
                        aria-pressed={active.run === run.run}
                        onClick={() => choose(run.run)}
                      >
                        {active.run === run.run && "✓ "}
                        {label}
                      </button>
                    ) : (
                      label
                    )}
                  </th>
                  <td>{timing.input} 维</td>
                  <td>{timing.parameters}</td>
                  <td>
                    {!run ? "排队中" : done ? "初筛完成" : states[run.status]} ·{" "}
                    {Math.min(run?.epoch ?? 0, 50)} / 50
                  </td>
                  <td className="focus-score">{formatScore(best?.score)}</td>
                  <td>{formatScore(current?.score)}</td>
                  <td>{current?.epoch ?? "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
