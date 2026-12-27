import type { Model, Run } from "@/types/studio";
import type { Batch, RouteRevision } from "./catalog";

function trainingKind(run?: Run, model?: Model) {
  const parent = run?.plan?.parent;
  if (parent?.encoder_only) return "编码器迁移";
  if ((run?.stage ?? model?.stage) === "arranger") return "编排训练";
  if (parent === null || (parent === undefined && model?.parent === null))
    return "基模训练";
  if (parent?.encoder_only === false) return "后训练";
  return parent || model?.parent ? "权重初始化" : "来源未记录";
}

export function trainingInfo(run?: Run, model?: Model) {
  const fingerprint = run?.plan?.dataset || model?.dataset;
  return {
    kind: trainingKind(run, model),
    parent: run?.plan?.parent?.id ?? model?.parent,
    fingerprint,
    dataset: run?.dataset_name || fingerprint?.slice(0, 12) || "未记录",
  };
}

function trainingRow(name: string, run?: Run, batch?: Batch) {
  const model = batch?.checkpoints[0];
  return {
    name,
    run,
    batch,
    started: run?.started_at ?? model?.created ?? "",
    ...trainingInfo(run, model),
  };
}

export function trainingRows(revision: RouteRevision) {
  return [
    ...revision.groups.map((batch) =>
      trainingRow(batch.checkpoints[0].run, batch.run, batch),
    ),
    ...revision.pending.map((run) => trainingRow(run.run, run)),
  ].sort(
    (a, b) =>
      b.started.localeCompare(a.started) || a.name.localeCompare(b.name),
  );
}
