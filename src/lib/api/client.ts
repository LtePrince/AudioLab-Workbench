import type {
  Chart,
  Health,
  Job,
  Model,
  ReleaseAction,
  Run,
  Song,
} from "@/types/studio";
import { normalizeChart, supportsDifficulty } from "@/lib/studio";
import type { Publication } from "@/types/models";

async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch("/api/v1/" + path, {
    ...options,
    cache: "no-store",
  });
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    throw Error(
      typeof error?.detail === "string"
        ? error.detail
        : error?.detail?.[0]?.msg || "请求失败（" + response.status + "）",
    );
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export const health = (signal: AbortSignal) =>
  api<Health>("health", { signal });
export const models = (signal: AbortSignal) =>
  api<Model[]>("models", { signal });
export const publicationLog = (signal: AbortSignal) =>
  api<Publication[]>("models/releases", { signal });
export const jobs = (signal: AbortSignal) => api<Job[]>("jobs", { signal });
export const songs = (signal: AbortSignal) => api<Song[]>("songs", { signal });
const songPath = (id: string) => "songs/" + encodeURIComponent(id);
export const song = (id: string, signal: AbortSignal) =>
  api<Song>(songPath(id), { signal });
export const songMediaUrl = (
  id: string,
  kind: "audio" | "cover" | "illustration",
) => "/api/v1/" + songPath(id) + "/" + kind;
export const songResult = (id: string, signal: AbortSignal) =>
  api<Chart>(songPath(id) + "/result", { signal }).then(normalizeChart);

const audioExtensions = new Map([
  ["audio/ogg", "ogg"],
  ["application/ogg", "ogg"],
  ["audio/mpeg", "mp3"],
  ["audio/mp3", "mp3"],
  ["audio/wav", "wav"],
  ["audio/x-wav", "wav"],
  ["audio/flac", "flac"],
  ["audio/x-flac", "flac"],
]);

export async function songFile(id: string, signal: AbortSignal) {
  const track = await song(id, signal);
  const response = await fetch(songMediaUrl(id, "audio"), { signal });
  if (!response.ok) throw Error("载入原曲失败，请检查曲目库中的音频。");
  const blob = await response.blob();
  const type = blob.type.split(";")[0].trim();
  const extension = audioExtensions.get(type);
  if (!extension || !blob.size) throw Error("原曲音频为空或格式不受支持。");
  const name = track.name.replace(/[/\\]/g, "_") + "." + extension;
  return {
    audio: new File([blob], name, { type }),
    bpm: track.bpm,
    difficulty: track.has_difficulty === false ? undefined : track.difficulty,
  };
}
export const runs = (signal: AbortSignal) => api<Run[]>("training", { signal });
export const jobPath = (id: string) => "jobs/" + encodeURIComponent(id);
export const job = (id: string, signal: AbortSignal) =>
  api<Job>(jobPath(id), { signal });
export const mediaUrl = (id: string, artifact: "audio" | "chart" | "package") =>
  "/api/v1/" + jobPath(id) + "/" + artifact;
export const result = (id: string, signal: AbortSignal) =>
  api<Chart>(jobPath(id) + "/result", { signal }).then(normalizeChart);
export const release = (id: string, action: ReleaseAction) =>
  api<Model>("models/" + encodeURIComponent(id) + "/" + action, {
    method: "POST",
  });
export const submit = async (
  file: File,
  model: Pick<Model, "id" | "config" | "fixed_density">,
  bpm: string,
  difficulty: string,
) => {
  const data = new FormData();
  data.set("file", file);
  data.set("model_id", model.id);
  data.set("density", String(model.fixed_density ?? 1));
  if (bpm.trim()) data.set("bpm", bpm);
  if (supportsDifficulty(model)) {
    const value = Number(difficulty);
    if (!difficulty.trim() || !Number.isFinite(Math.fround(value)) || value < 0)
      throw Error("请输入有效的非负目标定数。");
    data.set("difficulty", String(value));
  }
  return api<Job>("jobs", { method: "POST", body: data });
};
export const removeJob = (id: string) =>
  api<void>(jobPath(id), { method: "DELETE" });
