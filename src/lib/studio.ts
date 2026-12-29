import type { Chart, Job, Model } from "@/types/studio";

export const TARGET_DIFFICULTY = { min: 0, max: 20, step: 0.1 };

export function initialDifficulty(value?: number): string {
  const { min, max } = TARGET_DIFFICULTY;
  return value != null && value >= min && value <= max ? value.toFixed(1) : "";
}

export function readyModels(models: Model[]) {
  return models
    .filter((m) => m.status === "published" && m.available)
    .sort((a, b) => Number(b.is_default) - Number(a.is_default));
}
export function supportsDifficulty(model?: Pick<Model, "config">) {
  return model?.config?.model?.difficulty_fusion === "adaln";
}
export function modelLabel(model: Model) {
  return [
    model.architecture,
    model.version,
    model.epoch > 0 ? "E" + model.epoch : null,
    model.run,
  ]
    .filter(Boolean)
    .join(" · ");
}
export function jobLabel(job: Job, model?: Model) {
  const label = model ? modelLabel(model) : job.model_id;
  return job.difficulty == null
    ? label
    : `目标定数 ${job.difficulty} · ${label}`;
}
export function title(name: string) {
  return name.replace(/\.(mp3|flac|ogg|wav)$/i, "");
}
export function time(seconds: number | null) {
  if (seconds === null || !Number.isFinite(seconds)) return "–:––";
  const s = Math.max(0, Math.floor(seconds));
  return (
    String(Math.floor(s / 60)).padStart(2, "0") +
    ":" +
    String(s % 60).padStart(2, "0")
  );
}
export function date(iso: string) {
  const stamp = new Date(iso);
  return Number.isFinite(stamp.getTime())
    ? stamp.toLocaleString("zh-CN", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      })
    : "—";
}
export const percent = (x: number) =>
  Math.round(100 * Math.max(0, Math.min(x, 1))) + "%";
export const busy = (job: Job) =>
  job.status === "queued" || job.status === "running";
export function validateFile(file: Pick<File, "name" | "size">) {
  if (!/\.(wav|mp3|flac|ogg)$/i.test(file.name))
    return "请使用 WAV、MP3、FLAC 或 OGG 音频。";
  if (file.size === 0) return "文件为空，请重新选择。";
  if (file.size > 128 * 1024 ** 2) return "音频超过 128 MiB，请换一首曲目。";
  return "";
}

export function normalizeChart(chart: Chart) {
  if (
    !Number.isFinite(chart.duration) ||
    chart.duration <= 0 ||
    !Number.isFinite(chart.bpm) ||
    chart.bpm <= 0 ||
    !Array.isArray(chart.notes) ||
    chart.notes.some(
      (n) =>
        !n ||
        !Number.isFinite(n.time) ||
        !Number.isFinite(n.end) ||
        n.time < 0 ||
        n.time > chart.duration ||
        (n.type === "hold" &&
          (n.end <= n.time || n.end > chart.duration + 0.001)) ||
        ![0, 1, 2, 3].includes(n.lane) ||
        !["tap", "drag", "hold", "flick"].includes(n.type),
    )
  )
    throw Error("谱面包含无法预览的时间或轨道。");
  return { ...chart, notes: [...chart.notes].sort((a, b) => a.time - b.time) };
}

/** Never merge jobs by filename, model, or approximate duration. */
export function playbackKey(job: Job) {
  const digest = job.audio_sha256;
  return job.status === "completed" && digest && /^[0-9a-f]{64}$/i.test(digest)
    ? "audio:" + digest.toLowerCase()
    : "job:" + job.id;
}

export function sameAudioVersions(job: Job, jobs: Job[]) {
  const key = playbackKey(job);
  if (!key.startsWith("audio:")) return [];
  const versions = jobs.filter((j) => playbackKey(j) === key);
  return versions.some((v) => v.id === job.id) ? versions : [];
}
