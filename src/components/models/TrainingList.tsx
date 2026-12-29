import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Boxes, Check } from "lucide-react";
import {
  type Batch,
  type RouteRevision,
  representative,
} from "@/lib/models/catalog";
import { trainingRows } from "@/lib/models/trainingBatches";
import { date } from "@/lib/studio";
import type { Model } from "@/types/studio";
import { states } from "../training/RunProgress";
import css from "./Registry.module.css";

type Props = {
  revision: RouteRevision;
  active?: Batch;
  selected: string;
  choose: (model: Model) => void;
};

export function TrainingList({ revision, active, selected, choose }: Props) {
  const [kind, filterKind] = useState("全部");
  const [dataset, filterDataset] = useState("");
  const rows = trainingRows(revision);
  const datasets = new Map<string, string>();
  for (const row of rows) {
    if (row.fingerprint) datasets.set(row.fingerprint, row.dataset);
  }
  const kinds = new Set([
    "全部",
    "基模训练",
    "后训练",
    ...rows.map((row) => row.kind),
  ]);
  const scope = datasets.has(dataset) ? dataset : "";
  const currentKind = kinds.has(kind) ? kind : "全部";
  const matching = rows.filter((row) => !scope || row.fingerprint === scope);
  const visible = matching.filter(
    (row) => currentKind === "全部" || row.kind === currentKind,
  );

  function openWeights(batch: Batch) {
    choose(representative(batch, selected));
    const detail = document.getElementById("batch-weights");
    detail?.focus({ preventScroll: true });
    detail?.scrollIntoView({ block: "start" });
  }

  return (
    <section
      id="training-batches"
      className={"card " + css.panel}
      aria-labelledby="training-batches-title"
    >
      <div className={css.topline}>
        <h2 id="training-batches-title">
          <Boxes />
          训练批次
        </h2>
        <small>
          当前版本 · {datasets.size > 0 && <>{datasets.size} 个数据集 · </>}
          {rows.length} 批训练
        </small>
      </div>
      <div className={css.batchFilters}>
        <div className={css.inline} role="group" aria-label="训练类型">
          {[...kinds].map((label) => (
            <button
              key={label}
              className={css.shortcut}
              aria-pressed={currentKind === label}
              onClick={() => filterKind(label)}
            >
              {label}{" "}
              {label === "全部"
                ? matching.length
                : matching.filter((row) => row.kind === label).length}
            </button>
          ))}
        </div>
        {datasets.size > 1 && (
          <select
            aria-label="按数据集筛选训练批次"
            value={scope}
            onChange={(event) => filterDataset(event.target.value)}
          >
            <option value="">全部数据集</option>
            {[...datasets].map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        )}
      </div>
      <div className={css.batches}>
        {visible.map(
          ({
            batch,
            name,
            run,
            kind,
            dataset,
            fingerprint,
            parent,
            started,
          }) => (
            <div
              key={batch?.id ?? name}
              className={css.batchRow}
              aria-current={batch && batch === active ? "true" : undefined}
            >
              <div>
                <strong>{name}</strong>
                <small>
                  {started && date(started)}
                  {started && " · "}
                  {run?.version ?? batch?.checkpoints[0].version}
                </small>
              </div>
              <div>
                <span title={fingerprint}>数据集 {dataset}</span>
                <small>
                  {kind}
                  {parent && " · 来源 " + parent}
                </small>
              </div>
              <div>
                {run ? (
                  <span className={"status " + run.status}>
                    {states[run.status]}
                  </span>
                ) : (
                  "暂无训练记录"
                )}
                <small>
                  {run && (
                    <>
                      {run.epoch} / {run.epochs} 轮 ·{" "}
                    </>
                  )}
                  {batch ? batch.checkpoints.length + " 份权重" : "尚无权重"}
                </small>
              </div>
              <div className={css.batchActions}>
                {run && (
                  <Link
                    className="text-link"
                    href={"/training?run=" + encodeURIComponent(name)}
                    aria-label={name + " 训练曲线"}
                  >
                    训练曲线 <ArrowUpRight size={14} />
                  </Link>
                )}
                {batch && (
                  <button
                    className="text-link"
                    aria-label={name + " 查看权重"}
                    onClick={() => openWeights(batch)}
                  >
                    {batch === active ? (
                      <>
                        <Check size={14} />
                        当前批次
                      </>
                    ) : (
                      "查看权重 ↑"
                    )}
                  </button>
                )}
              </div>
            </div>
          ),
        )}
        {!visible.length && (
          <p role="status">
            当前筛选下暂无{currentKind === "全部" ? "训练" : currentKind}记录
          </p>
        )}
      </div>
    </section>
  );
}
