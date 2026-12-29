export type ArrangementStage = "P2" | "P3";
export type TrainingStage =
  "planner" | "arranger" | "joint" | "ar" | "diffusion";
export interface Score {
  chord_ratio?: number;
  hold_ratio?: number;
  quick_repeat_rate?: number;
  lane_coverage?: number;
  lane_imbalance?: number;
  joint_f1?: number | null;
  event_f1?: number | null;
  lane_f1?: number | null;
  type_f1?: number | null;
  hold_f1?: number | null;
  f1_25: number;
  f1_50: number;
  p_50: number;
  r_50: number;
  ratio: number;
  tail_10s_recall: number;
  gaps_over10s_at_least10ref: number;
}
export interface Model {
  created?: string;
  route?: string;
  stage?: string;
  architecture_key?: string;
  dataset?: string;
  config?: {
    model?: {
      encoder?: string;
      encoder_layers?: number;
      decoder_layers?: number;
      dim?: number;
      heads?: number;
      difficulty_embedding?: "none" | "mlp";
      difficulty_fusion?: "none" | "adaln";
      difficulty_dim?: number;
    };
  };
  planner_id?: string | null;
  parent?: string | null;
  component_sha256?: Record<string, string> | null;
  fixed_density?: number | null;
  id: string;
  architecture: string;
  version: string;
  run: string;
  epoch: number;
  sha256: string;
  status: "draft" | "published" | "archived";
  is_default: boolean;
  available: boolean;
  metrics: Score | null;
}
export type ReleaseAction = "publish" | "archive" | "default";
export interface Song {
  id: string;
  name: string;
  composer: string;
  charter: string;
  level: string;
  difficulty: number;
  has_difficulty?: boolean;
  bpm: number;
  offset: number;
  duration: number;
  note_count: number;
  audio_sha256: string;
  tags: string[];
  has_cover: boolean;
}
export interface Job {
  id: string;
  filename: string;
  audio_sha256?: string | null;
  model_id: string;
  density: number;
  difficulty?: number | null;
  bpm: number;
  created_at: string;
  status: "queued" | "running" | "completed" | "failed";
  progress: number;
  error: string | null;
  duration: number | null;
  note_count: number | null;
}
export type ComparisonRow = {
  name: string;
  split: "val" | "dev" | "oracle";
  metrics: Score;
};
export type Run = {
  route?: string;
  stage?: "P1" | ArrangementStage | TrainingStage;
  architecture_key?: string;
  dataset_name?: string | null;
  projection?: {
    version: string;
    max_actions_per_lane: number;
    count_releases: boolean;
    hold_priority: string;
    tie_break: string;
  } | null;
  plan?: {
    device?: string;
    dataset?: string;
    recipe?: Model["config"];
    parent?: { id: string; encoder_only?: boolean } | null;
  };
  run: string;
  architecture: string;
  version: string;
  status: "running" | "completed" | "failed" | "interrupted" | "stopped";
  epoch: number;
  epochs: number;
  updated_at: string;
  best_epoch?: number | null;
  best_score?: number | null;
  density_weight?: number | null;
  audio_config?: {
    win_length: number;
    hop_length: number;
    stride: number;
    stack: number;
  } | null;
  peak_gpu_mib?: number | null;
  started_at?: string | null;
  epoch_seconds?: number | null;
  updates?: number | null;
  history: Array<{
    epoch: number;
    loss: number;
    seconds?: number;
    model_id?: string;
    validation?: {
      seconds?: number;
      metrics: { step_loss: number | null };
    } | null;
    joint_f1?: number | null;
    f1_25?: number | null;
    f1_50: number | null;
  }>;
  comparison: ComparisonRow[];
  screened_epoch?: number | null;
  screened_comparison?: ComparisonRow[] | null;
};
export type Note = {
  time: number;
  end: number;
  lane: 0 | 1 | 2 | 3;
  type: "tap" | "hold" | "flick" | "drag";
};
export type Chart = {
  duration: number;
  bpm: number;
  notes: Note[];
  layout: string;
};
export type Health = { status: "ok"; free_gib: number };
