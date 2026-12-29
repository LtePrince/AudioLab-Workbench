import { useState } from "react";
import Link from "next/link";
import { ChevronRight, Clock3, Disc3, Music2, AudioLines } from "lucide-react";
import { songMediaUrl } from "@/lib/api/client";
import { date, modelLabel, percent, time, title } from "@/lib/studio";
import { songDetailPath, tagHelp } from "@/lib/library";
import type { Job, Model, Song } from "@/types/studio";
import css from "./Library.module.css";

export function Cover({
  song,
  large = false,
}: {
  song?: Song;
  large?: boolean;
}) {
  const [broken, setBroken] = useState(false);
  if (!song?.has_cover || broken)
    return (
      <span className={css.placeholder}>
        <Disc3 />
      </span>
    );
  return (
    <img
      src={songMediaUrl(song.id, large ? "illustration" : "cover")}
      loading={large ? "eager" : "lazy"}
      alt={large ? song.name + " 曲绘" : ""}
      onError={() => setBroken(true)}
    />
  );
}

export function SongTags({ song }: { song: Song }) {
  return (
    <div className={css.attributes}>
      {song.tags.map((tag) => (
        <Link
          key={tag}
          title={tagHelp[tag]}
          href={"/library?tag=" + encodeURIComponent(tag)}
        >
          {tag}
        </Link>
      ))}
    </div>
  );
}

export function SongCard({ song, query }: { song: Song; query: string }) {
  return (
    <Link
      prefetch={false}
      href={songDetailPath(song.id) + query}
      className={css.songCard}
      aria-label={
        song.name +
        " · " +
        song.composer +
        " · " +
        song.level +
        " " +
        song.difficulty.toFixed(1)
      }
    >
      <div className={css.art}>
        <Cover song={song} />
        <span className={css.level}>
          {song.level} <b>{song.difficulty.toFixed(1)}</b>
        </span>
        <span className={css.length}>
          <Clock3 size={12} />
          {time(song.duration)}
        </span>
      </div>
      <div className={css.cardBody}>
        <strong className="ellipsis" title={song.name}>
          {song.name}
        </strong>
        <small className="ellipsis" title={song.composer}>
          {song.composer}
        </small>
        <div className={css.facts}>
          <span>
            <AudioLines />
            {song.bpm} BPM
          </span>
          <span>
            <Music2 />
            {song.note_count} 音符
          </span>
          <ChevronRight size={15} />
        </div>
      </div>
    </Link>
  );
}

export function JobStatus({ job }: { job: Job }) {
  return (
    <span className={"status " + job.status}>
      {job.status === "completed"
        ? "已完成"
        : job.status === "queued"
          ? "排队中"
          : job.status === "running"
            ? "推理中 " + percent(job.progress)
            : "失败"}
    </span>
  );
}

export function Recording({
  job,
  model,
  song,
  query,
}: {
  job: Job;
  model?: Model;
  song?: Song;
  query: string;
}) {
  const label = model ? modelLabel(model) : job.model_id;
  return (
    <Link
      prefetch={false}
      href={"/library/jobs/" + job.id + query}
      className={css.record}
    >
      <div className={css.thumb}>
        <Cover song={song} />
      </div>
      <div className={css.recordTitle}>
        <strong className="ellipsis" title={job.filename}>
          {title(job.filename)}
        </strong>
        <small className="ellipsis">
          {song
            ? song.level +
              " " +
              song.difficulty.toFixed(1) +
              " · " +
              song.composer
            : "本地上传"}
        </small>
      </div>
      <div className={css.recordModel} title={label}>
        <strong className="ellipsis">
          {job.difficulty != null && `目标定数 ${job.difficulty} · `}
          {model?.architecture || job.model_id}
        </strong>
        <small className="ellipsis">
          {model
            ? [model.version, model.epoch ? "E" + model.epoch : null, model.run]
                .filter(Boolean)
                .join(" · ")
            : job.model_id}
        </small>
      </div>
      <div className={css.recordTime}>
        <span>
          {time(job.duration)}　·　{job.note_count ?? "—"} 音符
        </span>
        <small>{date(job.created_at)}</small>
      </div>
      <JobStatus job={job} />
      <ChevronRight size={17} />
    </Link>
  );
}
