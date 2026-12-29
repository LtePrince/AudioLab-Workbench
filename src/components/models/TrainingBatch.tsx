import Link from "next/link";
import { ArrowUpRight, ChevronLeft, ChevronRight, Layers3 } from "lucide-react";
import { formatScore } from "@/lib/evaluation";
import { type Batch, headline } from "@/lib/models/catalog";
import { batchDescription, batchTitle, statusNames } from "@/lib/models/routes";
import type { Model, ReleaseAction, Run } from "@/types/studio";
import { trainingInfo } from "@/lib/models/trainingBatches";
import { Checkpoint } from "./Checkpoint";
import css from "./Registry.module.css";

const label = (model: Model) =>
  model.epoch ? "第 " + model.epoch + " 轮" : "轮次未记录";
function marks(m: Model, run?: Run) {
  return [
    m.is_default ? "默认" : statusNames[m.status],
    run?.best_epoch === m.epoch ? "选模分最高" : "",
    !m.available ? "不可用" : "",
  ].filter(Boolean);
}

type SavedBatch = {
  group: Batch;
  model: Model;
  choose: (m: Model) => void;
  waiting: string;
  update: (m: Model, a: ReleaseAction) => void;
};
export function TrainingBatch(props: SavedBatch | { pending: Run }) {
  const run = "pending" in props ? props.pending : props.group.run;
  const item = "pending" in props ? props.pending : props.model;
  const model = "model" in props ? props.model : undefined;
  const info = trainingInfo(run, model);
  return (
    <section className={"card " + css.panel} id="batch-weights" tabIndex={-1}>
      <div className={css.topline}>
        <h2>
          <Layers3 />
          {batchTitle(item)}
        </h2>
        {run && (
          <Link
            className="text-link"
            href={"/training?run=" + encodeURIComponent(run.run)}
          >
            训练曲线
            <ArrowUpRight size={14} />
          </Link>
        )}
      </div>
      <div className={css.batchMeta}>
        <span className="version">{info.kind}</span>
        <strong>{item.run}</strong>
        <span title={info.fingerprint}>数据集 {info.dataset}</span>
      </div>
      <p>{batchDescription(item, run)}</p>
      {(model?.planner_id || info.parent || run?.updates != null) && (
        <div className={css.deps}>
          {info.parent && (
            <Link href={"/models?model=" + encodeURIComponent(info.parent)}>
              来源权重 {info.parent} ↗
            </Link>
          )}
          {model?.planner_id && (
            <Link
              href={"/models?model=" + encodeURIComponent(model.planner_id)}
            >
              节奏规划 {model.planner_id} ↗
            </Link>
          )}
          {run?.updates != null && (
            <small>{run.updates.toLocaleString("en-US")} 次更新</small>
          )}
        </div>
      )}
      {"pending" in props ? (
        <small>
          已完成 {props.pending.epoch} / {props.pending.epochs}{" "}
          轮，尚未保存权重。
        </small>
      ) : (
        <BatchWeights {...props} />
      )}
    </section>
  );
}

function BatchWeights({ group, model, choose, waiting, update }: SavedBatch) {
  const { checkpoints, run } = group;
  const index = checkpoints.indexOf(model);
  const marked = checkpoints.filter(
    (m) =>
      m.is_default || m.status === "published" || m.epoch === run?.best_epoch,
  );
  return (
    <>
      <div className={css.epoch}>
        <label htmlFor="epoch">保存轮次</label>
        <select
          id="epoch"
          value={model.id}
          aria-label="选择轮次"
          onChange={(e) =>
            choose(checkpoints.find((m) => m.id === e.target.value)!)
          }
        >
          {checkpoints.map((m) => {
            const score = headline(m);
            return (
              <option key={m.id} value={m.id}>
                {[
                  label(m),
                  ...marks(m, run),
                  score.value != null
                    ? score.label + " " + formatScore(score.value)
                    : "",
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </option>
            );
          })}
        </select>
        {checkpoints.length > 1 && (
          <>
            <button
              className="outline"
              aria-label="上一份权重"
              disabled={index === 0}
              onClick={() => choose(checkpoints[index - 1])}
            >
              <ChevronLeft size={16} />
            </button>
            <button
              className="outline"
              aria-label="下一份权重"
              disabled={index === checkpoints.length - 1}
              onClick={() => choose(checkpoints[index + 1])}
            >
              <ChevronRight size={16} />
            </button>
          </>
        )}
      </div>
      {checkpoints.length > 1 && marked.length > 0 && (
        <div className={css.inline}>
          {marked.map((m) => (
            <button
              key={m.id}
              className={css.shortcut}
              aria-pressed={m.id === model.id}
              onClick={() => choose(m)}
            >
              {label(m)} ·{" "}
              {marks(m, run)
                .filter((mark) => mark !== "草稿")
                .join(" / ")}
            </button>
          ))}
        </div>
      )}
      <Checkpoint
        key={model.id}
        model={model}
        waiting={waiting}
        update={update}
      />
    </>
  );
}
