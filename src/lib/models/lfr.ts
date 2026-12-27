import type { Run } from "@/types/studio";

const sampleRate = 22050;
const original = { win_length: 2048, hop_length: 512, stack: 4, stride: 2 };

type Clock = NonNullable<Run["audio_config"]>;
export type SweepArm = {
  base: string;
  seed73: string;
  seed101: string;
  clock: Clock;
};

// S1 and S2 keep their original identities, including S2 retests for S1.
const steps = [
  [128, 2],
  [128, 4],
  [256, 1],
  [256, 2],
  [256, 4],
  [512, 1],
  [512, 2],
];
export const arms: SweepArm[] = [512, 1024, 2048].flatMap((win_length) =>
  steps.map(([hop_length, stride]) => {
    const key = `w${win_length}-h${hop_length}-s${stride}`;
    const inS1 =
      win_length !== 512 &&
      (hop_length === 512 || (hop_length === 256 && stride !== 1));
    return {
      base: `p1-lfr-${inS1 ? "s1" : "s2"}-${key}`,
      seed73: `p1-lfr-s2-${key}-seed73`,
      seed101: `p1-lfr-s2-${key}-seed101`,
      clock: { win_length, hop_length, stride, stack: 4 },
    };
  }),
);

// D already exists in S1. Keep its ID, queue position and original retest IDs.
const widths = [1, 2, 3, 4, 6, 8];
for (const stack of widths) {
  if (stack === 4) continue;
  const base = `p1-lfr-s3-w2048-h512-s1-m${stack}`;
  arms.push({
    base,
    seed73: `${base}-seed73`,
    seed101: `${base}-seed101`,
    clock: { ...original, stride: 1, stack },
  });
}

export function stackGroup({ win_length, hop_length, stride, stack }: Clock) {
  if (win_length !== 2048 || hop_length !== 512 || stride !== 1)
    return undefined;
  return "ABCDEF"[widths.indexOf(stack)];
}

const trials = new Map<string, { arm: SweepArm; seed: number }>();
for (const arm of arms) {
  trials.set(arm.base, { arm, seed: 42 });
  trials.set(arm.seed73, { arm, seed: 73 });
  trials.set(arm.seed101, { arm, seed: 101 });
}

export function lfrTrial(run?: Run) {
  return run?.architecture === "AL-Planner4K-LFR"
    ? trials.get(run.run)
    : undefined;
}

export function screeningRun(run: Run) {
  return lfrTrial(run)?.seed === 42;
}

export function sweepPhase(run: Run) {
  const trial = lfrTrial(run);
  if (!trial) return undefined;
  if (trial.seed !== 42) return "复测";
  return run.epoch > 50 ? "长训" : "初筛";
}

export function screeningTarget(run: Run) {
  return lfrTrial(run) && run.epoch <= 50 ? 50 : run.epochs;
}

export function screened(run?: Run) {
  return (
    !!run &&
    screeningRun(run) &&
    (run.status === "stopped" || run.status === "completed") &&
    run.epoch === 50
  );
}

export function retested(run?: Run) {
  return (
    !!run &&
    sweepPhase(run) === "复测" &&
    (run.status === "stopped" || run.status === "completed") &&
    run.epoch === 50
  );
}

export function lfrTiming(run?: Run) {
  const trial = lfrTrial(run);
  const clock = lfrClock(run?.audio_config ?? trial?.arm.clock ?? original);
  return {
    ...clock,
    title:
      clock.title +
      (trial && trial.seed !== 42 ? ` · 复测种子 ${trial.seed}` : ""),
  };
}

export function lfrClock(clock: Clock) {
  const { win_length, hop_length, stack, stride } = clock;
  const group = stackGroup(clock);
  const input = 128 * stack;
  const parameters = (input * 256 + 256).toLocaleString("zh-CN");
  const width = `${group ? group + " " : ""}${stack} 帧`;
  const ms = (samples: number) => ((1000 * samples) / sampleRate).toFixed(2);
  return {
    group,
    input,
    parameters,
    short: `${width} · 窗 ${win_length} · 帧移 ${hop_length} · 步进 ${stride}`,
    compact: `${win_length} / ${hop_length} / ${stride} · ${width}`,
    step: ms(hop_length * stride),
    title: `P1 · LFR · 窗 ${win_length} / 帧移 ${hop_length} · ${width}拼接，步进 ${stride} 帧`,
    facts: [
      `窗长 ${win_length} 点（${ms(win_length)} ms）`,
      `帧移 ${hop_length} 点（${ms(hop_length)} ms）`,
      `Mel 帧率 ${(sampleRate / hop_length).toFixed(2)} Hz`,
      `${stack} 帧拼接，步进 ${stride} 帧`,
      `编码步长 ${ms(hop_length * stride)} ms`,
      `投影输入 ${input} 维`,
      `投影参数 ${parameters} 个`,
    ],
  };
}
