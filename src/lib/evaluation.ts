import type { Model, ArrangementStage, Score } from "@/types/studio";

export function arrangementStage(
  item: Pick<Model, "architecture" | "stage">,
): ArrangementStage | null {
  if (item.stage === "P2" || item.stage === "P3") return item.stage;
  if (item.architecture === "AL-Arrange4K") return "P2";
  if (item.architecture === "AL-Chart4K") return "P3";
  return null;
}

export const stageLabel = { P2: "P2 · 真值起点训练", P3: "P3 · 预测起点适配" };
export function formatScore(value: number | null | undefined, digits = 4) {
  return value != null && Number.isFinite(value) ? value.toFixed(digits) : "—";
}
export const arrangementMeasures: ReadonlyArray<[keyof Score, string]> = [
  ["joint_f1", "联合 F1"],
  ["lane_f1", "轨道 F1"],
  ["type_f1", "键型 F1"],
  ["hold_f1", "长按 F1"],
];
