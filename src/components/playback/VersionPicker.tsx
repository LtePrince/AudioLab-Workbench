"use client";
import { useState } from "react";
import { ArrowLeftRight, Layers3 } from "lucide-react";
import { date, jobLabel } from "@/lib/studio";
import type { Job, Model } from "@/types/studio";

export function VersionPicker({
  job,
  versions,
  models,
  onSelect,
}: {
  job: Job;
  versions: Job[];
  models?: Model[];
  onSelect: (id: string) => void;
}) {
  const [last, setLast] = useState("");
  const other =
    versions.find((j) => j.id === last && j.id !== job.id) ??
    versions.find((j) => j.id !== job.id);
  if (!other) return null;
  function label(item: Job) {
    const model = models?.find((m) => m.id === item.model_id);
    return [
      jobLabel(item, model),
      ...(item.difficulty == null ? [item.density.toFixed(2) + "×"] : []),
      item.bpm + " BPM",
      date(item.created_at),
    ].join(" · ");
  }
  function change(id: string) {
    setLast(job.id);
    onSelect(id);
  }
  return (
    <div className="version-picker">
      <label>
        <Layers3 size={15} />
        同曲对比
        <select
          aria-label="切换同音源谱面"
          value={job.id}
          title={label(job)}
          onChange={(e) => change(e.target.value)}
        >
          {versions.map((item) => (
            <option key={item.id} value={item.id}>
              {label(item)}
            </option>
          ))}
        </select>
      </label>
      <button
        className="text-action"
        title={"保持播放位置，切换到 " + label(other)}
        onClick={() => change(other.id)}
      >
        <ArrowLeftRight size={15} />
        切换
      </button>
    </div>
  );
}
