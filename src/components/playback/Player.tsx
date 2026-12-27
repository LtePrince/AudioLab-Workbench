import { useCallback, useState } from "react";
import {
  AudioLines,
  Columns2,
  Music2,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { Job, Chart, Song } from "@/types/studio";
import { time, title } from "@/lib/studio";
import type { View } from "@/lib/visualization/score";
import { result, songMediaUrl, songResult } from "@/lib/api/client";
import { useFeed } from "@/hooks/useFeed";
import { usePlayback } from "@/hooks/usePlayback";
import { Loading, Notice } from "@/components/layout/Notice";
import { ScoreCanvas, type Timeline } from "./ScoreCanvas";
import { NoteLegend } from "./NoteLegend";

export function originalLabel(song: Song) {
  return `原谱 · ${song.level} ${song.difficulty.toFixed(1)} · 4K 投影`;
}

function useChart(track: Job | Song) {
  const { id } = track;
  const fetchChart = "filename" in track ? result : songResult;
  const read = useCallback(
    async (signal: AbortSignal) => ({
      id,
      chart: await fetchChart(id, signal),
    }),
    [fetchChart, id],
  );
  const { data, error, refresh } = useFeed(read, 0);
  return {
    chart: data?.id === id ? data.chart : undefined,
    pending: error ? (
      <Notice error={error} retry={refresh} />
    ) : (
      <Loading label="载入谱面" />
    ),
  };
}

// Both canvases paint and seek through the same audio clock. The reference
// request only exists while the user is comparing the two scores.
function ScoreComparison({
  chart,
  reference,
  timeline,
}: {
  chart: Chart;
  reference: Song;
  timeline: Timeline;
}) {
  const original = useChart(reference);
  const label =
    originalLabel(reference) +
    (original.chart?.layout.includes("重叠") ? "（部分音符重叠）" : "");
  return (
    <div className="chart-pair">
      <figure>
        <figcaption>
          <strong>推理谱面</strong>
          <span>{chart.notes.length.toLocaleString("zh-CN")} 音符</span>
        </figcaption>
        <ScoreCanvas chart={chart} label="推理谱面" timeline={timeline} />
        <NoteLegend notes={chart.notes} />
      </figure>
      <figure>
        <figcaption>
          <strong>{label}</strong>
          <span>{reference.note_count.toLocaleString("zh-CN")} 音符</span>
        </figcaption>
        {original.chart ? (
          <>
            <ScoreCanvas
              chart={original.chart}
              label={label}
              timeline={timeline}
            />
            <NoteLegend notes={original.chart.notes} />
          </>
        ) : (
          original.pending
        )}
      </figure>
    </div>
  );
}

export function Player({
  track,
  audio,
  source,
  switcher,
  reference,
}: {
  track: Job | Song;
  audio: string;
  source: string;
  switcher?: React.ReactNode;
  reference?: Song;
}) {
  const [comparing, compare] = useState(false);
  const [view, change] = useState<View>("fall");
  const [seconds, span] = useState(12);
  const { chart, pending } = useChart(track);
  const duration = chart?.duration ?? track.duration ?? 0;
  const bpm = chart?.bpm ?? track.bpm;
  const count = chart?.notes.length ?? track.note_count;
  const isJob = "filename" in track;
  const name = isJob ? (reference?.name ?? title(track.filename)) : track.name;
  const song = isJob ? reference : track;
  const player = usePlayback(duration);
  const { cursor, seekTo, toggle } = player;
  const timeline = { cursor, seekTo, seconds, view };
  const paired = comparing && reference;
  return (
    <>
      <audio ref={player.ref} src={audio} preload="metadata" />
      <div className="track-controls">
        <div className="track-identity">
          <span
            className="mini-art"
            style={
              song?.has_cover
                ? {
                    backgroundImage: `url("${songMediaUrl(song.id, "cover")}")`,
                    backgroundPosition: "center",
                  }
                : undefined
            }
          >
            <Music2 size={19} />
          </span>
          <div className="track-meta">
            <strong className="ellipsis" title={isJob ? track.filename : name}>
              {name}
            </strong>
            <small className="track-summary">
              <span>
                {bpm.toFixed(1).replace(/\.0$/, "")} BPM　·　
                {count?.toLocaleString("zh-CN") ?? "—"} 音符{isJob && "　·　4K"}
              </span>
              {!switcher && (
                <span
                  className="ellipsis"
                  title={isJob ? source + " (" + track.model_id + ")" : source}
                >
                  {source}
                </span>
              )}
            </small>
          </div>
          <div className="view-switch" aria-label="谱面方向">
            <button
              aria-pressed={view === "fall"}
              onClick={() => change("fall")}
            >
              下落
            </button>
            <button
              aria-pressed={view === "roll"}
              onClick={() => change("roll")}
            >
              横向
            </button>
          </div>
        </div>
        {switcher}
        {reference && (
          <button
            className="outline compare-original"
            aria-expanded={comparing}
            onClick={() => compare((visible) => !visible)}
          >
            <Columns2 size={15} />
            {comparing ? "隐藏原谱对照" : "显示原谱对照"}
          </button>
        )}
      </div>
      {!chart ? (
        pending
      ) : paired ? (
        <ScoreComparison chart={chart} reference={paired} timeline={timeline} />
      ) : (
        <ScoreCanvas chart={chart} timeline={timeline} />
      )}
      <div className="transport">
        <button
          className="icon-btn reset"
          onClick={() => seekTo(0)}
          aria-label="回到开头"
        >
          <RotateCcw size={17} />
        </button>
        <button
          className="play"
          onClick={() => void toggle()}
          aria-label={player.playing ? "暂停" : "播放"}
        >
          {player.playing ? (
            <Pause size={17} fill="currentColor" />
          ) : (
            <Play size={17} fill="currentColor" />
          )}
        </button>
        <span>{time(cursor)}</span>
        <input
          className="slider"
          type="range"
          aria-label="播放位置"
          min={0}
          max={duration}
          step={0.01}
          value={cursor}
          onChange={(e) => seekTo(Number(e.target.value))}
          disabled={!duration}
          style={{
            backgroundSize:
              (duration ? (cursor / duration) * 100 : 0) + "% 100%",
          }}
        />
        <span>{time(duration)}</span>
        <button
          className="icon-btn"
          onClick={player.silence}
          aria-label={player.muted ? "取消静音" : "静音"}
        >
          {player.muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
        </button>
      </div>
      <Notice error={player.failure} />
      <div className="chart-note">
        <span>
          <AudioLines size={14} />
          {paired ? "同步播放 · 拖动任一谱面定位" : chart?.layout || "—"}
        </span>
        {chart && !paired && <NoteLegend notes={chart.notes} />}
        {view === "roll" && (
          <select
            aria-label="横向预览范围"
            value={seconds}
            onChange={(e) => span(Number(e.target.value))}
          >
            <option value={6}>6 秒</option>
            <option value={12}>12 秒</option>
            <option value={24}>24 秒</option>
            <option value={0}>整曲</option>
          </select>
        )}
      </div>
    </>
  );
}
