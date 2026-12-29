import type { Model, Run } from "@/types/studio";

export type Route = {
  id: string;
  title: string;
  subtitle: string;
  stages: string[];
  steps: string[];
  summary: string;
};

// Management is opt-in. Architecture names describe a particular encoder and
// stage and are not stable identifiers for a generation route.
export const routes: Route[] = [
  {
    id: "two-stage",
    title: "Two-Stage Generation",
    subtitle: "两阶段取音与编排",
    stages: ["planner", "arranger", "joint"],
    steps: ["音频编码", "起点规划", "四轨编排", "完整谱面"],
    summary:
      "规划器先预测起音时刻，编排器再根据起音和历史动作决定轨道、键型、重复次数与长按时长。",
  },
  {
    id: "e2e-AR",
    title: "E2E AR",
    subtitle: "端到端事件自回归",
    stages: ["ar"],
    steps: ["音频与历史事件", "下一事件时间", "同步动作组合或 EOS"],
    summary:
      "模型依次预测时间间隔和同一时刻的四轨动作，将生成的时间和动作作为下一步的历史。EOS 标记谱面结束。",
  },
  {
    id: "diffusion",
    title: "Diffusion",
    subtitle: "音频条件扩散生成",
    stages: ["diffusion"],
    steps: ["音频条件", "初始化噪声", "迭代去噪", "四轨谱面"],
    summary: "以音频特征为条件，通过多步去噪逐渐生成谱面。",
  },
];

export function routeOf(item: { route?: string; stage?: string }) {
  return routes.find(
    (r) => r.id === item.route && r.stages.includes(item.stage ?? ""),
  );
}

export const statusNames = {
  draft: "草稿",
  published: "已发布",
  archived: "已撤下",
};

// The generator lists every published model, including releases not yet
// reviewed for the management page.
export function releaseGroups(models: Model[]) {
  const groups = new Map<string, Model[]>();
  for (const m of models) {
    const name = routeOf(m)?.title ?? m.architecture;
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name)!.push(m);
  }
  return [...groups.entries()];
}

export function batchTitle(m: Model | Run) {
  switch (m.stage) {
    case "planner":
      return "节奏规划器";
    case "arranger":
      return "四轨编排器";
    case "joint":
      return "规划与编排联合训练";
    case "ar":
      return "同步事件自回归";
    case "diffusion":
      return "扩散生成";
    default:
      return m.architecture;
  }
}

export function batchDescription(m: Model | Run, run?: Run) {
  switch (m.stage) {
    case "planner":
      return "训练音频编码器和起音规划器。此阶段只输出起音时刻，可用于后续编排训练。";
    case "arranger":
      return "冻结音频编码器和规划器，训练编排器。推理时由规划器提供起音时刻。";
    case "joint":
      return "规划与编排共享编码器，联合优化两项任务。推理时由规划器提供起音时刻。";
    case "ar": {
      const rules = run?.projection;
      if (
        rules?.version !== "static-4k/1" ||
        !Number.isInteger(rules.max_actions_per_lane) ||
        rules.max_actions_per_lane < 1 ||
        typeof rules.count_releases !== "boolean"
      )
        return "未找到该批次的四轨投影配置。";
      const releases = rules.count_releases
        ? "长按松键计入上限"
        : "长按松键不计入上限";
      const limit = `每轨同一时刻最多 ${rules.max_actions_per_lane} 个动作，${releases}。`;
      const priority =
        rules.hold_priority === "earliest"
          ? "同轨长按重叠时保留先开始的。"
          : "";
      const order =
        rules.tie_break === "source_order"
          ? "超限时优先保留长按，其余按原谱顺序取舍。"
          : "";
      return limit + priority + order;
    }
    case "diffusion":
      return "根据音频条件逐步去噪，生成谱面事件。";
  }
}
