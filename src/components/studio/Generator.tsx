"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  AudioLines,
  ChevronDown,
  FileAudio2,
  LoaderCircle,
  SlidersHorizontal,
  WandSparkles,
  X,
} from "lucide-react";
import { message } from "@/hooks/useFeed";
import {
  initialDifficulty,
  modelLabel,
  readyModels,
  supportsDifficulty,
  TARGET_DIFFICULTY,
  validateFile,
} from "@/lib/studio";
import { releaseGroups } from "@/lib/models/routes";
import { songFile, submit } from "@/lib/api/client";
import type { Model, Job } from "@/types/studio";
import { PreviewSettings } from "@/components/playback/PreviewSettings";
import { Notice } from "@/components/layout/Notice";

export function Generator({
  initialSong,
  initialModel,
  models,
  onCreated,
  running,
  error,
  reload,
}: {
  initialSong?: string;
  initialModel?: string;
  models: Model[] | undefined;
  onCreated: (job: Job) => void;
  running: boolean;
  error: string;
  reload: () => void;
}) {
  const [modelId, choose] = useState(initialModel ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [difficulty, setDifficulty] = useState("");
  const [bpm, setBpm] = useState("");
  const [dragging, drag] = useState(false);
  const [warning, warn] = useState("");
  const [posting, post] = useState(false);
  const available = readyModels(models ?? []);
  const selected = modelId || available[0]?.id || "";
  const active = available.find((m) => m.id === selected);
  const valid = !!active;
  const conditioned = supportsDifficulty(active);
  const target = conditioned && difficulty !== "" ? Number(difficulty) : null;
  const targetLabel = conditioned
    ? target == null
      ? "拖动选择"
      : target.toFixed(1)
    : active
      ? "暂不支持"
      : "请选择模型";
  const field = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState(!!initialSong);
  useEffect(() => {
    if (!initialSong) return;
    const controller = new AbortController();
    songFile(initialSong, controller.signal)
      .then(({ audio, bpm, difficulty }) => {
        if (controller.signal.aborted) return;
        setFile(audio);
        if (bpm >= 30 && bpm <= 300) setBpm(String(bpm));
        setDifficulty(initialDifficulty(difficulty));
      })
      .catch((e) => {
        if (!controller.signal.aborted) warn(message(e));
      })
      .finally(() => {
        if (!controller.signal.aborted) setReading(false);
      });
    return () => controller.abort();
  }, [initialSong]);

  function retain(files: FileList | null) {
    if (!files?.length || posting || reading) return;
    const problem =
      files.length !== 1 ? "每次只能推理一首曲目。" : validateFile(files[0]);
    warn(problem);
    if (file) setDifficulty("");
    setFile(problem ? null : files[0]);
  }
  return (
    <form
      className="card generator"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!file || !active || posting || running) return;
        post(true);
        warn("");
        try {
          onCreated(await submit(file, active, bpm, difficulty));
        } catch (e) {
          warn(message(e));
        } finally {
          post(false);
        }
      }}
    >
      <div className="card-head">
        <h2>
          <SlidersHorizontal />
          推理设置
        </h2>
        <span className="lane-tag">
          <i />
          <i />
          <i />
          <i />
          4K 定轨
        </span>
      </div>
      <div
        className={
          "source" + (dragging ? " hovering" : "") + (file ? " loaded" : "")
        }
        onDragOver={(e) => {
          e.preventDefault();
          drag(true);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null))
            drag(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          drag(false);
          retain(e.dataTransfer.files);
        }}
      >
        <input
          ref={field}
          type="file"
          accept=".wav,.mp3,.flac,.ogg"
          hidden
          aria-label="选择音频文件"
          onChange={(e) => {
            retain(e.target.files);
            e.target.value = "";
          }}
        />
        <button
          type="button"
          disabled={posting || reading}
          className="pick"
          onClick={() => field.current?.click()}
        >
          {reading ? (
            <>
              <LoaderCircle className="spin" size={22} />
              正在载入原曲…
            </>
          ) : file ? (
            <>
              <FileAudio2 size={30} />
              <strong className="ellipsis">{file.name}</strong>
              <small>{(file.size / 1048576).toFixed(2)} MiB · 点击更换</small>
            </>
          ) : (
            <>
              <span className="pick-icon">
                <AudioLines size={25} />
                <b>+</b>
              </span>
              <strong>
                <em>选择音频</em> 或拖放至此
              </strong>
              <small>WAV · MP3 · FLAC · OGG &nbsp; / &nbsp; 最长 10 分钟</small>
            </>
          )}
        </button>
        {file && !posting && (
          <button
            aria-label="移除音频"
            className="remove icon-btn"
            type="button"
            onClick={() => {
              setFile(null);
              setDifficulty("");
            }}
          >
            <X size={16} />
          </button>
        )}
      </div>
      <div className="model-control">
        <div className="field-line">
          <label htmlFor="model">推理模型</label>
          <Link
            className="text-link"
            href={
              active
                ? "/models?model=" + encodeURIComponent(active.id)
                : "/models"
            }
          >
            管理版本
            <ArrowUpRight size={14} />
          </Link>
        </div>
        <div className="select-box">
          <select
            id="model"
            disabled={posting || !available.length}
            value={valid ? selected : ""}
            onChange={(e) => choose(e.target.value)}
          >
            {!valid && (
              <option value="" disabled>
                {!models
                  ? "正在加载模型…"
                  : !available.length
                    ? "暂无可用的发布版本"
                    : "当前版本不可用，请重新选择"}
              </option>
            )}
            {releaseGroups(available).map(([name, group]) => (
              <optgroup key={name} label={name}>
                {group.map((m) => (
                  <option key={m.id} value={m.id}>
                    {modelLabel(m)}
                    {m.is_default ? "（默认）" : ""}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          <ChevronDown size={16} />
        </div>
        {active?.architecture === "AL-Diff4K" && (
          <p className="muted" style={{ marginTop: 8 }}>
            三月版按原始时轴采样，每窗最多用前 95.1 秒音频生成 190.2
            秒谱面。更长的音频分窗生成。请核对 BPM，音符按 1/32 拍取整。
          </p>
        )}
      </div>
      <div className="tuning">
        <div>
          <div className="field-line">
            <label htmlFor="difficulty">目标定数</label>
            <output
              htmlFor="difficulty"
              className={target == null ? "muted" : undefined}
            >
              {targetLabel}
            </output>
          </div>
          <input
            id="difficulty"
            className="slider"
            type="range"
            {...TARGET_DIFFICULTY}
            value={target ?? TARGET_DIFFICULTY.min}
            aria-valuetext={targetLabel}
            disabled={!conditioned || posting || reading}
            onChange={(e) => setDifficulty(e.currentTarget.value)}
            // An untouched range already sits at zero. Explicitly choosing it
            // doesn't fire a change event.
            onPointerUp={(e) => {
              if (conditioned && target == null)
                setDifficulty(e.currentTarget.value);
            }}
            onKeyDown={(e) => {
              if (target == null && e.key === "Home") setDifficulty("0");
            }}
            style={{
              backgroundSize:
                ((target ?? 0) / TARGET_DIFFICULTY.max) * 100 + "% 100%",
            }}
          />
        </div>
        <div>
          <label htmlFor="bpm">
            {active?.architecture === "AL-Diff4K"
              ? "量化与导出 BPM"
              : "导出 BPM"}
          </label>
          <input
            type="number"
            id="bpm"
            min={30}
            max={300}
            step="any"
            inputMode="decimal"
            value={bpm}
            placeholder="默认 120"
            disabled={posting || reading}
            onChange={(e) => setBpm(e.target.value)}
          />
        </div>
      </div>
      <PreviewSettings />
      <Notice
        error={warning || error}
        retry={error && !warning ? reload : undefined}
      />
      <button
        className="primary generate"
        type="submit"
        disabled={
          !file ||
          posting ||
          !valid ||
          running ||
          (conditioned && target == null)
        }
      >
        {posting || running ? (
          <LoaderCircle size={18} className="spin" />
        ) : (
          <WandSparkles size={18} />
        )}
        {posting ? "正在上传…" : running ? "正在推理…" : "生成谱面"}
      </button>
    </form>
  );
}
