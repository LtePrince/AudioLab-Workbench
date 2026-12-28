import type { Job, Model, Song } from "@/types/studio";
import { modelLabel } from "./studio";

export const pageSize = 24;
export const tagHelp: Record<string, string> = {
  低速: "低于 150 BPM",
  中速: "150 至不足 190 BPM",
  高速: "至少 190 BPM",
  低密度: "平均每秒少于 5 个音符",
  中密度: "平均每秒 5 至不足 7 个音符",
  高密度: "平均每秒至少 7 个音符",
  多押: "至少四分之一的起点有多个音符",
  长条: "Hold 占比至少 15%",
  千物量: "全曲至少 1000 个音符",
  滑键: "Drag 占比至少 30%",
  连打: "连续至少 24 个单点 Tap，间隔不超过 140 毫秒",
  纵连: "同一位置附近连续至少 4 个单点 Tap，间隔不超过 140 毫秒",
  交互: "连续至少 16 个左右交替的单点 Tap，间隔不超过 140 毫秒",
};

export const defaultFilters = {
  q: "",
  min: "",
  max: "",
  bpmMin: "",
  bpmMax: "",
  tags: [] as string[],
  any: false,
  status: "",
  sort: "",
  page: 1,
};
export type Filters = typeof defaultFilters;
export type View = "songs" | "jobs";

export function songDetailPath(id: string) {
  return "/library/songs/" + encodeURIComponent(id);
}

// Catalog IDs are folder names, not opaque hashes.
export function readSongId(value: unknown) {
  if (
    typeof value !== "string" ||
    !value.trim() ||
    value === "." ||
    value === ".." ||
    /[/\\\0]/.test(value)
  )
    return undefined;
  return value;
}

// Dynamic path segments arrive encoded, unlike the workbench search params.
export function readSongSegment(segment: string) {
  try {
    return readSongId(decodeURIComponent(segment));
  } catch {
    return undefined;
  }
}

export function readFilters(
  params: Pick<URLSearchParams, "get" | "getAll">,
): Filters {
  const get = (key: string) => params.get(key) || "";
  const number = (key: string) =>
    /^\d+(\.\d+)?$/.test(get(key)) ? get(key) : "";
  const page = Number(get("page"));
  return {
    q: get("q"),
    min: number("min"),
    max: number("max"),
    bpmMin: number("bpmMin"),
    bpmMax: number("bpmMax"),
    tags: [
      ...new Set(
        params.getAll("tag").filter((tag) => Object.hasOwn(tagHelp, tag)),
      ),
    ],
    any: get("any") === "1",
    status: get("status"),
    sort: get("sort"),
    page: Number.isSafeInteger(page) && page > 0 ? page : 1,
  };
}

export function libraryQuery(view: View, f: Filters) {
  const params = new URLSearchParams();
  if (view === "jobs") params.set("tab", "jobs");
  for (const key of ["q", "min", "max", "bpmMin", "bpmMax", "sort"] as const)
    if (f[key]) params.set(key, f[key]);
  if (view === "jobs" && f.status) params.set("status", f.status);
  for (const tag of f.tags) params.append("tag", tag);
  if (f.any) params.set("any", "1");
  if (f.page > 1) params.set("page", String(f.page));
  return params.size ? "?" + params.toString() : "";
}

export function matchOriginal(job: Job, songs: Song[]) {
  const digest = job.audio_sha256?.toLowerCase();
  if (!digest || !/^[\da-f]{64}$/.test(digest)) return;
  return songs.find((s) => s.audio_sha256.toLowerCase() === digest);
}

export type Entry =
  | { song: Song; job?: undefined; model?: undefined }
  | { song?: Song; job: Job; model?: Model };

function normalize(value: string) {
  return value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");
}

function numberInRange(value: number | undefined, min: string, max: string) {
  if (!min && !max) return true;
  return (
    value !== undefined &&
    (!min || value >= Number(min)) &&
    (!max || value <= Number(max))
  );
}

export function rangeError(f: Filters) {
  if (f.min && f.max && Number(f.min) > Number(f.max))
    return "最低定数不能高于最高定数。";
  if (f.bpmMin && f.bpmMax && Number(f.bpmMin) > Number(f.bpmMax))
    return "最低 BPM 不能高于最高 BPM。";
  return "";
}

function entryName(row: Entry) {
  return row.job ? row.job.filename : row.song.name;
}

export function filterEntries(entries: Entry[], f: Filters) {
  const terms = f.q
    .normalize("NFKC")
    .toLowerCase()
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const result = entries.filter(({ song, job, model }) => {
    if (job && f.status && job.status !== f.status) return false;
    if (
      !numberInRange(song?.difficulty, f.min, f.max) ||
      !numberInRange(song?.bpm ?? job?.bpm, f.bpmMin, f.bpmMax)
    )
      return false;
    if (f.tags.length) {
      const selected = (tag: string) => !!song?.tags.includes(tag);
      if (!(f.any ? f.tags.some(selected) : f.tags.every(selected)))
        return false;
    }
    if (!terms.length) return true;
    const fields = [
      song?.name,
      song?.composer,
      song?.charter,
      song?.level,
      job?.filename,
      job?.model_id,
      model && modelLabel(model),
      ...(song?.tags ?? []),
    ]
      .filter((v): v is string => !!v)
      .map((s) => s.normalize("NFKC").toLowerCase());
    return terms.every((term) => {
      const range = term.match(/^(\d{1,2}(?:\.\d+)?)[-~–](\d{1,2}(?:\.\d+)?)$/);
      if (range) return numberInRange(song?.difficulty, range[1], range[2]);
      if (term.startsWith("#"))
        return song?.tags.some((tag) => tag.includes(term.slice(1)));
      if (/^\d{1,2}\.\d+$/.test(term)) return song?.difficulty === Number(term);
      if (
        /^\d{1,2}$/.test(term) &&
        song &&
        Math.floor(song.difficulty) === Number(term)
      )
        return true;
      const key = normalize(term);
      return fields.some(
        (text) => text.includes(term) || (key && normalize(text).includes(key)),
      );
    });
  });
  const byName = (a: Entry, b: Entry) =>
    entryName(a).localeCompare(entryName(b), "zh-CN", { numeric: true });
  const value = (item: Entry) =>
    f.sort === "bpm"
      ? (item.song?.bpm ?? item.job?.bpm)
      : f.sort === "notes"
        ? item.job
          ? item.job.note_count
          : item.song.note_count
        : item.song?.difficulty;
  if (f.sort === "title") return result.sort(byName);
  if (["asc", "desc", "bpm", "notes"].includes(f.sort)) {
    return result.sort((a, b) => {
      const x = value(a),
        y = value(b);
      if (x == null || y == null) return Number(x == null) - Number(y == null);
      return (f.sort === "asc" ? x - y : y - x) || byName(a, b);
    });
  }
  return result;
}
