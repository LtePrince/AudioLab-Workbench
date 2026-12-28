"use client";
import { useEffect, useRef, useState } from "react";
import {
  Download,
  Headphones,
  Maximize2,
  Minimize2,
  Package,
  Settings2,
  LoaderCircle,
  Waves,
} from "lucide-react";
import type { Job, Model, Song } from "@/types/studio";
import {
  busy,
  percent,
  modelLabel,
  playbackKey,
  sameAudioVersions,
} from "@/lib/studio";
import { mediaUrl, songMediaUrl } from "@/lib/api/client";
import { matchOriginal } from "@/lib/library";
import { PreviewControls } from "./PreviewSettings";
import { VersionPicker } from "./VersionPicker";
import { Player, originalLabel } from "./Player";
import { Loading, Notice } from "@/components/layout/Notice";

export function Preview({
  job,
  song,
  loading,
  models,
  jobs,
  onSelect,
}: {
  job?: Job;
  song?: Song;
  loading?: boolean;
  models?: Model[];
  jobs?: Job[];
  onSelect?: (id: string) => void;
}) {
  const model = models?.find((m) => m.id === job?.model_id);
  const panel = useRef<HTMLElement>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const playable = job ? job.status === "completed" : !!song;
  const [canExpand, allowExpand] = useState(false);
  const [expanded, showExpanded] = useState(false);
  useEffect(() => {
    allowExpand(!!document.fullscreenEnabled);
    const sync = () =>
      showExpanded(document.fullscreenElement === panel.current);
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);
  const expandLabel = expanded ? "退出全屏" : "全屏预览";
  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement === panel.current)
        await document.exitFullscreen();
      else await panel.current?.requestFullscreen();
    } catch {
      // The browser can deny fullscreen inside an embedded page.
      allowExpand(false);
    }
  }
  return (
    <section className="card preview" ref={panel}>
      <div className="card-head">
        <h2>
          <Headphones />
          谱面预览
        </h2>
        {playable && (
          <div className="exports">
            {job && (
              <>
                <a
                  download
                  className="outline"
                  aria-label="下载谱面 JSON"
                  href={mediaUrl(job.id, "chart")}
                >
                  <Download size={15} />
                  JSON
                </a>
                {job.note_count === 0 ? (
                  <button
                    className="outline package"
                    disabled
                    title="空谱面无法打包"
                  >
                    <Package size={15} />
                    Phira 曲包
                  </button>
                ) : (
                  <a
                    download
                    className="outline package"
                    aria-label="下载 Phira 曲包"
                    href={mediaUrl(job.id, "package")}
                  >
                    <Package size={15} />
                    Phira 曲包
                  </a>
                )}
              </>
            )}
            <button
              type="button"
              className="outline preview-options"
              aria-expanded={settingsOpen}
              aria-label="预览设置"
              title="预览设置"
              onClick={() => setSettingsOpen((open) => !open)}
            >
              <Settings2 size={16} />
              <span>预览设置</span>
            </button>
            {canExpand && (
              <button
                className="outline expand-preview"
                onClick={toggleFullscreen}
                aria-label={expandLabel}
                title={expandLabel}
              >
                {expanded ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
              </button>
            )}
          </div>
        )}
      </div>
      {playable && settingsOpen && <PreviewControls />}
      {loading ? (
        <Loading />
      ) : !job && song ? (
        <Player
          key={song.id}
          track={song}
          audio={songMediaUrl(song.id, "audio")}
          source={originalLabel(song)}
        />
      ) : !job ? (
        <div className="empty stage-empty">
          <Waves size={40} />
          <strong>等待第一首曲目</strong>生成后可以在这里试听和预览谱面。
        </div>
      ) : busy(job) ? (
        <div className="empty stage-empty" role="status">
          <LoaderCircle className="spin" size={32} />
          <strong>
            {job.status === "running" ? "正在生成" : "已排队"} ·{" "}
            {percent(job.progress)}
          </strong>
          <span className="ellipsis">{job.filename}</span>
          <progress value={job.progress} max={1} />
        </div>
      ) : job.status === "failed" ? (
        <div className="stage-empty empty">
          <strong className="ellipsis">{job.filename}</strong>
          <Notice error={job.error || "任务未完成"} />
        </div>
      ) : (
        <Track
          key={playbackKey(job)}
          job={job}
          reference={song && matchOriginal(job, [song])}
          jobs={jobs}
          source={model ? modelLabel(model) : job.model_id}
          versions={onSelect && jobs ? sameAudioVersions(job, jobs) : []}
          models={models}
          onSelect={onSelect}
        />
      )}
    </section>
  );
}

function Track({
  job,
  reference,
  jobs,
  source,
  versions,
  models,
  onSelect,
}: {
  job: Job;
  reference?: Song;
  jobs?: Job[];
  source: string;
  versions: Job[];
  models?: Model[];
  onSelect?: (id: string) => void;
}) {
  // Keep the audio element, its URL and the browser clock across same-byte chart changes.
  const [original, remember] = useState(job.id);
  const audioId = jobs?.some(
    (item) => item.id === original && playbackKey(item) === playbackKey(job),
  )
    ? original
    : job.id;
  useEffect(() => {
    // A deleted original requires a fresh audio source. Reuse the replacement thereafter.
    if (original !== audioId) remember(audioId);
  }, [audioId, original]);
  const switcher =
    versions.length > 1 && onSelect ? (
      <VersionPicker
        job={job}
        versions={versions}
        models={models}
        onSelect={onSelect}
      />
    ) : null;
  return (
    <Player
      key={audioId}
      audio={mediaUrl(audioId, "audio")}
      track={job}
      source={source}
      switcher={switcher}
      reference={reference}
    />
  );
}
