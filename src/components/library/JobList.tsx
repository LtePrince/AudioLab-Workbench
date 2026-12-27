import {
  CirclePlay,
  History,
  Download,
  ChevronRight,
  Disc3,
  ArrowRight,
} from "lucide-react";
import { date, modelLabel, title, time, percent, busy } from "@/lib/studio";
import { mediaUrl } from "@/lib/api/client";
import { Notice, Loading } from "@/components/layout/Notice";
import type { Job, Model } from "@/types/studio";
import Link from "next/link";

export function JobList({
  jobs,
  models,
  selected,
  onSelect,
  error,
  refresh,
  recent,
}: {
  jobs?: Job[];
  models?: Model[];
  selected?: string;
  onSelect: (id: string) => void;
  error?: string;
  refresh: () => void;
  recent?: boolean;
}) {
  return (
    <section className="card job-list">
      <div className="card-head">
        <h2>
          <History />
          {recent ? "最近生成" : "推理记录"}
        </h2>
        {recent ? (
          <Link className="text-link" href="/library?tab=jobs">
            查看全部 <ArrowRight size={14} />
          </Link>
        ) : (
          <button className="text-action" onClick={refresh}>
            刷新
          </button>
        )}
      </div>
      <Notice error={error} retry={refresh} />
      {!jobs && !error && <Loading />}
      {jobs?.length === 0 && <div className="empty">暂无曲目</div>}
      {jobs?.map((job) => {
        const model = models?.find((m) => m.id === job.model_id);
        return (
          <div
            key={job.id}
            className="job-row"
            data-playing={job.id === selected}
          >
            <button
              className="row-body"
              aria-label={"查看 " + job.filename}
              aria-pressed={selected === job.id}
              onClick={() => onSelect(job.id)}
            >
              <span className="track-icon">
                {job.id === selected ? <Disc3 /> : <CirclePlay />}
              </span>
              <span className="track-meta">
                <strong className="ellipsis">{title(job.filename)}</strong>
                <small className="ellipsis" title={job.model_id}>
                  {model ? modelLabel(model) : job.model_id}
                </small>
              </span>
              <span className="job-params">
                {time(job.duration)} <b>·</b> {job.note_count ?? "—"} 音符
              </span>
              <span className="job-date">{date(job.created_at)}</span>
              <span className={"status " + job.status}>
                {job.status === "completed"
                  ? "已完成"
                  : job.status === "queued"
                    ? "排队中"
                    : busy(job)
                      ? percent(job.progress)
                      : "失败"}
              </span>
            </button>
            {job.status === "completed" ? (
              <a
                className="icon-btn"
                aria-label={"下载 " + job.filename + " 的谱面"}
                download
                href={mediaUrl(job.id, "chart")}
              >
                <Download size={16} />
              </a>
            ) : (
              <button
                className="icon-btn"
                aria-label={"查看 " + job.filename + " 的状态"}
                onClick={() => onSelect(job.id)}
              >
                <ChevronRight size={17} />
              </button>
            )}
          </div>
        );
      })}
    </section>
  );
}
