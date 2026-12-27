"use client";

import { useMemo, useState } from "react";
import { ChartNoAxesCombined } from "lucide-react";
import { arrangementStage } from "@/lib/evaluation";
import { routeOf } from "@/lib/models/routes";
import type { Run } from "@/types/studio";
import { series, epochScale, type Metric } from "@/lib/visualization/training";

const left = 58,
  width = 397,
  top = 16,
  height = 137;
const labels = {
  loss: "训练损失",
  validation_loss: "验证损失",
  f1_25: "起点 F1@25 ms",
  f1_50: "起点 F1@50 ms",
  joint_f1: "整曲联合 F1",
};

function Curve({
  history,
  metric,
  active,
  inspect,
  best,
}: {
  history: Run["history"];
  metric: Metric;
  active: number | null;
  inspect: (epoch: number | null) => void;
  best?: number | null;
}) {
  const scale = useMemo(() => epochScale(history), [history]);
  const line = useMemo(() => {
    const data = series(history, metric);
    if (!data) return null;
    const points = data.points.map((p) => ({
      ...p,
      x: left + width * scale.x(p.epoch),
      y: top + height * data.y(p.value),
    }));
    const path = points
      .map((p) => p.x.toFixed(2) + "," + p.y.toFixed(2))
      .join(" ");
    return { points, path, levels: data.levels };
  }, [history, metric, scale]);

  const sparse = metric !== "loss" && line?.points.length !== history.length;
  const latest = sparse ? line?.points.at(-1)?.epoch : undefined;
  const selected =
    history.find((h) => h.epoch === (active ?? latest)) ?? history.at(-1);
  const current = line?.points.find((p) => p.epoch === selected?.epoch);
  const highlight = line?.points.find((p) => p.epoch === best);
  const label = labels[metric];
  const read =
    current?.value.toFixed(4) ??
    (sparse ? (metric === "validation_loss" ? "未验证" : "未评测") : "—");

  function pointer(event: React.PointerEvent<SVGSVGElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - box.left) * 480) / box.width;
    inspect(scale.nearest((x - left) / width));
  }
  function keyboard(event: React.KeyboardEvent<SVGSVGElement>) {
    if (!selected) return;
    const index = history.indexOf(selected);
    switch (event.key) {
      case "ArrowRight":
      case "ArrowUp":
        inspect(history[index + 1]?.epoch ?? scale.end);
        break;
      case "ArrowLeft":
      case "ArrowDown":
        inspect(history[index - 1]?.epoch ?? scale.start);
        break;
      case "Home":
        inspect(scale.start);
        break;
      case "End":
      case "Escape":
        inspect(null);
        break;
      default:
        return;
    }
    event.preventDefault();
  }
  return (
    <div className={"curve " + metric}>
      <h3>
        {label}
        {selected && <span>第 {selected.epoch} 轮</span>}
        <strong>{read}</strong>
      </h3>
      {!line || !selected ? (
        <div className="empty">
          {metric === "validation_loss"
            ? "该区间尚无验证损失"
            : sparse
              ? "该区间尚无整曲评测"
              : "等待训练数据"}
        </div>
      ) : (
        <svg
          viewBox="0 0 480 186"
          tabIndex={0}
          role="slider"
          aria-label={label + "，使用左右方向键查看各轮数据"}
          aria-valuemin={scale.start}
          aria-valuemax={scale.end}
          aria-valuenow={selected.epoch}
          aria-valuetext={"第 " + selected.epoch + " 轮，" + label + " " + read}
          onPointerMove={pointer}
          onPointerDown={pointer}
          onPointerLeave={(e) => {
            if (e.pointerType !== "touch") inspect(null);
          }}
          onBlur={() => inspect(null)}
          onKeyDown={keyboard}
        >
          {line.levels.map((text, i) => {
            const y = top + height * (1 - i / 4);
            return (
              <g key={i}>
                <line
                  x1={left}
                  y1={y}
                  x2={left + width}
                  y2={y}
                  stroke="var(--border)"
                  strokeDasharray={i ? "4 4" : undefined}
                />
                <text x={left - 10} y={y + 4} textAnchor="end">
                  {text}
                </text>
              </g>
            );
          })}
          {scale.ticks.map((epoch) => (
            <text
              key={epoch}
              x={left + width * scale.x(epoch)}
              y={height + top + 23}
              textAnchor="middle"
            >
              {epoch}
            </text>
          ))}
          <polyline
            points={line.path}
            stroke="currentColor"
            strokeWidth={line.points.length > 100 ? 1.4 : 2}
            strokeDasharray={
              sparse && line.points.length < history.length ? "3 4" : undefined
            }
            strokeLinejoin="round"
            fill="none"
          />
          {(line.points.length <= 20 ||
            (sparse && line.points.length < history.length)) &&
            line.points.map((p) => (
              <circle
                key={p.epoch}
                cx={p.x}
                cy={p.y}
                r={line.points.length > 40 ? 1.6 : 2.7}
                fill="currentColor"
              />
            ))}
          {active !== null && (
            <line
              x1={left + width * scale.x(selected.epoch)}
              y1={top}
              x2={left + width * scale.x(selected.epoch)}
              y2={height + top}
              stroke="currentColor"
              strokeDasharray="4 3"
              opacity={0.55}
            />
          )}
          {current && (
            <circle
              cx={current.x}
              cy={current.y}
              r={4}
              stroke="currentColor"
              strokeWidth={2}
              fill="white"
            />
          )}
          {highlight && (
            <path
              d="M0 -7 L7 0 L0 7 L-7 0Z"
              transform={"translate(" + highlight.x + " " + highlight.y + ")"}
              fill="#ec9e35"
              stroke="white"
              strokeWidth={1.5}
            />
          )}
        </svg>
      )}
    </div>
  );
}

export function Curves({ run }: { run: Run }) {
  const stage = arrangementStage(run);
  const route = routeOf(run);
  const [evaluation, setEvaluation] = useState(false);
  const [limit, change] = useState(0);
  const [active, inspect] = useState<number | null>(null);
  const history = useMemo(
    () => run.history.slice(-limit),
    [run.history, limit],
  );
  const best = history.some((h) => h.epoch === run.best_epoch)
    ? run.best_epoch
    : null;
  const metrics: Metric[] = !route
    ? ["loss", stage ? "joint_f1" : "f1_50"]
    : evaluation
      ? ["f1_50", run.stage === "planner" ? "f1_25" : "joint_f1"]
      : ["loss", "validation_loss"];
  const highlight = route && !evaluation ? null : best;
  return (
    <>
      <div className="curves-title">
        <h3>
          <ChartNoAxesCombined size={16} />
          训练曲线
        </h3>
        {route && (
          <div className="view-switch" role="group" aria-label="曲线指标">
            {["训练与验证", "自由生成"].map((label, index) => (
              <button
                key={label}
                aria-pressed={evaluation === (index === 1)}
                onClick={() => {
                  setEvaluation(index === 1);
                  inspect(null);
                }}
              >
                {label}
              </button>
            ))}
          </div>
        )}
        {run.epoch > 20 && (
          <div className="view-switch" role="group" aria-label="显示轮次范围">
            {[0, 100, 20]
              .filter((n) => n < run.epoch)
              .map((n) => (
                <button
                  key={n}
                  aria-pressed={limit === n}
                  onClick={() => {
                    change(n);
                    inspect(null);
                  }}
                >
                  {n ? "近 " + n + " 轮" : "全部"}
                </button>
              ))}
          </div>
        )}
      </div>
      <div className="curves">
        {metrics.map((metric) => (
          <Curve
            key={metric}
            metric={metric}
            history={history}
            active={active}
            inspect={inspect}
            best={highlight}
          />
        ))}
      </div>
      {history.length > 0 && (
        <div className="curve-foot">
          {highlight != null && (
            <span>
              <i />
              最佳轮次
            </span>
          )}
          <span>
            {evaluation
              ? "只显示已完成整曲评测的轮次，虚线连接相邻评测点。"
              : route
                ? "每轮结束后更新，验证损失仅在执行验证的轮次记录。"
                : stage
                  ? "联合 F1 只在整曲评测轮采样。"
                  : "横轴为轮次，纵轴随区间缩放。"}
            点选曲线或用方向键查看数值。
          </span>
          {active !== null && (
            <button className="text-action" onClick={() => inspect(null)}>
              回到最新
            </button>
          )}
        </div>
      )}
    </>
  );
}
