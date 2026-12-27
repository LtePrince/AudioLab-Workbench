import { Fragment } from "react";
import { arrangementMeasures, formatScore } from "@/lib/evaluation";
import type { Model } from "@/types/studio";

export function ModelDetails({ model }: { model: Model }) {
  const score = model.metrics;
  if (!score) return null;
  return (
    <>
      {model.stage !== "planner" && (
        <>
          <dt>整曲评测</dt>
          <dd>验证集 · 自由生成 · ±50 ms</dd>
          {arrangementMeasures.map(([key, label]) => (
            <Fragment key={key}>
              <dt>{label}</dt>
              <dd>{formatScore(score[key])}</dd>
            </Fragment>
          ))}
        </>
      )}
      <dt>起点 F1</dt>
      <dd>
        ±25 ms　{formatScore(score.f1_25)}　 /　±50 ms　
        {formatScore(score.f1_50)}
      </dd>
      <dt>起点精确率</dt>
      <dd>{formatScore(score.p_50)}</dd>
      <dt>起点召回率</dt>
      <dd>{formatScore(score.r_50)}</dd>
    </>
  );
}
