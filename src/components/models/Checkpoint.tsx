import { Fragment } from "react";
import Link from "next/link";
import {
  Archive,
  ArrowUpRight,
  ChevronDown,
  Disc3,
  Star,
  Upload,
} from "lucide-react";
import { useJobs } from "@/hooks/useFeed";
import { formatScore } from "@/lib/evaluation";
import { title } from "@/lib/studio";
import { statusNames } from "@/lib/models/routes";
import type { Model, ReleaseAction } from "@/types/studio";
import { ModelDetails } from "./ModelMetrics";
import css from "./Registry.module.css";

function Artifacts({ model }: { model: Model }) {
  const { data } = useJobs();
  const matches = data?.filter(
    (job) => job.model_id === model.id && job.status === "completed",
  );
  const latest = matches?.[0];
  if (!latest) return null;
  const query = "?tab=jobs&q=" + encodeURIComponent(model.id);
  return (
    <div className={css.outputs}>
      <Disc3 size={17} />
      <Link href={"/library/jobs/" + latest.id + query} className="ellipsis">
        最近样谱 · {title(latest.filename)}
      </Link>
      <Link className="text-link" href={"/library" + query}>
        全部 {matches?.length} 份<ArrowUpRight size={13} />
      </Link>
    </div>
  );
}

function SavedMetrics({ model }: { model: Model }) {
  const score = model.metrics;
  if (!score) return null;
  const fullChart = model.stage !== "planner";
  const entries = fullChart
    ? ([
        ["起点 F1 · 50 ms", score.f1_50],
        ["起点 F1 · 25 ms", score.f1_25],
        ["单键联合 F1", score.joint_f1],
        ["整组事件 F1", score.event_f1],
      ] as const)
    : ([
        ["起点 F1 · 50 ms", score.f1_50],
        ["起点 F1 · 25 ms", score.f1_25],
        ["精确率 · 50 ms", score.p_50],
        ["召回率 · 50 ms", score.r_50],
      ] as const);
  return (
    <>
      <div className={css.metrics}>
        {entries.map(([label, value]) => (
          <div key={label}>
            <small>{label}</small>
            <strong>{formatScore(value)}</strong>
          </div>
        ))}
      </div>
      <small>
        验证集 · 自由生成 ·{" "}
        {fullChart
          ? "单键联合 F1 匹配时间、轨道与键型，整组事件 F1 要求同一时刻的所有动作匹配。时间容差均为 ±50 ms。"
          : "规划器只评估起音时刻。"}
      </small>
    </>
  );
}

export function Checkpoint({
  model: m,
  waiting,
  update,
}: {
  model: Model;
  waiting: string;
  update: (m: Model, a: ReleaseAction) => void;
}) {
  const published = m.status === "published";
  const planner = m.stage === "planner";
  return (
    <div className={css.checkpoint}>
      <div className={css.inline}>
        <strong>{m.id}</strong>
        <span className={"status " + m.status}>{statusNames[m.status]}</span>
        {m.is_default && (
          <span className="badge">
            <Star size={12} fill="currentColor" />
            工作台默认
          </span>
        )}
        {!m.available && (
          <span className="status failed">权重或依赖不可用</span>
        )}
      </div>
      <SavedMetrics model={m} />
      <Artifacts model={m} />
      <div className={css.actions}>
        {!planner && published && m.available && (
          <Link
            className="primary"
            href={"/?model=" + encodeURIComponent(m.id)}
          >
            去工作台
            <ArrowUpRight size={16} />
          </Link>
        )}
        {planner ? (
          <small>规划器只预测起音，无法单独发布为完整谱面模型。</small>
        ) : !published ? (
          <button
            className="primary"
            disabled={!!waiting || !m.available}
            onClick={() => update(m, "publish")}
          >
            <Upload size={15} />
            {m.status === "archived" ? "重新发布" : "发布此轮"}
          </button>
        ) : !m.is_default ? (
          <>
            <button
              className="outline"
              disabled={!!waiting || !m.available}
              onClick={() => update(m, "default")}
            >
              <Star size={14} />
              设为默认
            </button>
            <button
              className="text-action"
              disabled={!!waiting}
              onClick={() => update(m, "archive")}
            >
              <Archive size={14} />
              撤下
            </button>
          </>
        ) : (
          <small>切换默认版本后可撤下</small>
        )}
      </div>
      <details>
        <summary>
          权重与评测详情
          <ChevronDown size={14} />
        </summary>
        <dl>
          <dt>模型 ID</dt>
          <dd>{m.id}</dd>
          <dt>架构与版本</dt>
          <dd>
            {m.architecture} · {m.version}
          </dd>
          <dt>训练批次</dt>
          <dd>{m.run}</dd>
          {m.dataset && (
            <>
              <dt>数据集指纹</dt>
              <dd>
                <code>{m.dataset}</code>
              </dd>
            </>
          )}
          {m.component_sha256 ? (
            Object.entries(m.component_sha256).map(([name, hash]) => (
              <Fragment key={name}>
                <dt>{name.toUpperCase()} SHA-256</dt>
                <dd>
                  <code>{hash}</code>
                </dd>
              </Fragment>
            ))
          ) : (
            <>
              <dt>SHA-256</dt>
              <dd>
                <code>{m.sha256}</code>
              </dd>
            </>
          )}
          <ModelDetails model={m} />
        </dl>
      </details>
    </div>
  );
}
