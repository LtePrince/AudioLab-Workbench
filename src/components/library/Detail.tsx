"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  Disc3,
  Maximize2,
  Trash2,
  WandSparkles,
  X,
} from "lucide-react";
import { Loading, Notice } from "@/components/layout/Notice";
import { Preview } from "@/components/playback/Preview";
import { message, useFeed } from "@/hooks/useFeed";
import {
  job as fetchJob,
  song as fetchSong,
  models,
  songs,
  removeJob,
} from "@/lib/api/client";
import {
  libraryQuery,
  matchOriginal,
  readFilters,
  songDetailPath,
  type View,
} from "@/lib/library";
import { busy, date, modelLabel, time, title } from "@/lib/studio";
import type { Job, Model, Song } from "@/types/studio";
import { Cover, JobStatus, SongTags } from "./Entries";
import css from "./Detail.module.css";

export function Detail({ kind, id }: { kind: View; id: string }) {
  const params = useSearchParams();
  const back = "/library" + libraryQuery(kind, readFilters(params));
  return (
    <>
      <div className={css.crumbs}>
        <Link href={back}>
          <ArrowLeft size={16} />
          返回{kind === "songs" ? "原曲列表" : "推理记录"}
        </Link>
        <span>/</span> 曲目详情
      </div>
      {kind === "songs" ? (
        <Original id={id} />
      ) : (
        <Inference id={id} back={back} />
      )}
    </>
  );
}

function Original({ id }: { id: string }) {
  const read = useCallback(
    (signal: AbortSignal) => fetchSong(id, signal),
    [id],
  );
  const { data: song, error, refresh } = useFeed(read, 0);
  if (error) return <Notice error={error} retry={refresh} />;
  if (!song) return <Loading label="读取原曲" />;
  return (
    <>
      <Information song={song} />
      <div className="stage">
        <Preview song={song} />
      </div>
    </>
  );
}

const pollJob = (job: Job) => (busy(job) ? 1200 : 0);

function Inference({ id, back }: { id: string; back: string }) {
  const read = useCallback((signal: AbortSignal) => fetchJob(id, signal), [id]);
  const { data: job, error, refresh } = useFeed(read, pollJob);
  const catalog = useFeed(songs, 0);
  const releases = useFeed(models, 0);
  const router = useRouter();
  const [deleting, setDeleting] = useState(false);
  const [problem, show] = useState("");
  if (!job)
    return error ? (
      <Notice error={error} retry={refresh} />
    ) : (
      <Loading label="读取推理记录" />
    );
  const original = catalog.data && matchOriginal(job, catalog.data);
  const model = releases.data?.find((m) => m.id === job.model_id);
  async function remove() {
    if (
      !job ||
      !confirm(
        "确定删除「" +
          job.filename +
          "」的推理记录、上传副本和生成结果？此操作无法撤销。",
      )
    )
      return;
    setDeleting(true);
    show("");
    try {
      await removeJob(id);
      router.replace(back);
    } catch (e) {
      show(message(e));
      setDeleting(false);
    }
  }
  return (
    <>
      <Notice error={error} retry={refresh} />
      <Notice error={catalog.error} retry={catalog.refresh} />
      <Information
        song={original}
        job={job}
        model={model}
        checking={!catalog.data && !catalog.error}
      />
      <div className="stage">
        <Preview job={job} models={releases.data} song={original} />
      </div>
      {!busy(job) && (
        <div className={css.delete}>
          <Notice error={problem} />
          <button
            className="text-action danger"
            onClick={remove}
            disabled={deleting}
          >
            <Trash2 size={14} />
            删除推理记录
          </button>
        </div>
      )}
    </>
  );
}

function Artwork({ song }: { song?: Song }) {
  const panel = useRef<HTMLDialogElement>(null);
  if (!song?.has_cover)
    return (
      <div className={css.art}>
        <Cover />
      </div>
    );
  return (
    <>
      <button
        className={css.art}
        aria-label="放大曲绘"
        onClick={() => panel.current?.showModal()}
      >
        <Cover song={song} large />
        <span>
          <Maximize2 size={15} />
        </span>
      </button>
      <dialog
        className={css.enlarged}
        aria-label={song.name + " 曲绘"}
        ref={panel}
        onClick={(event) => {
          if (event.target === event.currentTarget) panel.current?.close();
        }}
      >
        <Cover song={song} large />
        <button
          type="button"
          aria-label="关闭曲绘"
          onClick={() => panel.current?.close()}
        >
          <X size={18} />
        </button>
      </dialog>
    </>
  );
}

function Information({
  song,
  job,
  model,
  checking,
}: {
  song?: Song;
  job?: Job;
  model?: Model;
  checking?: boolean;
}) {
  return (
    <section className={`card ${css.detail}`}>
      <Artwork song={song} />
      <div className={css.info}>
        <div className={css.heading}>
          <div className="kicker">
            <i />
            {job ? "推理记录" : "PHIGROS"}
          </div>
          {song && (
            <span className={css.difficulty}>
              {job ? "原谱 " : ""}
              {song.level} {song.difficulty.toFixed(1)}
            </span>
          )}
          {job && <JobStatus job={job} />}
        </div>
        <h1>{song?.name ?? (job && title(job.filename))}</h1>
        {song && (
          <div className={css.credits}>
            <span>
              曲师 <strong>{song.composer || "—"}</strong>
            </span>
            <span>
              谱师 <strong>{song.charter || "—"}</strong>
            </span>
          </div>
        )}
        {job && !song && (
          <small>
            {checking ? "正在匹配原曲…" : "本地曲库未匹配到相同音频"}
          </small>
        )}
        <dl className={css.metrics}>
          <div>
            <dt>时长</dt>
            <dd>{time(song?.duration ?? job?.duration ?? null)}</dd>
          </div>
          <div>
            <dt>{job ? "导出 BPM" : "BPM"}</dt>
            <dd>{job?.bpm ?? song?.bpm}</dd>
          </div>
          <div>
            <dt>{job ? "推理音符" : "原谱音符"}</dt>
            <dd>{job ? (job.note_count ?? "—") : song?.note_count}</dd>
          </div>
          {job?.difficulty != null ? (
            <div>
              <dt>目标定数</dt>
              <dd>{job.difficulty}</dd>
            </div>
          ) : job ? (
            <div>
              <dt>谱面密度</dt>
              <dd>{job.density.toFixed(2)}×</dd>
            </div>
          ) : (
            <div>
              <dt>音频偏移</dt>
              <dd>{Math.round((song?.offset ?? 0) * 1000)} ms</dd>
            </div>
          )}
        </dl>
        {song && (
          <div className={css.features}>
            <span>{job ? "原谱标签" : "谱面标签"}</span>
            <SongTags song={song} />
          </div>
        )}
        {job && (
          <dl className={css.summary}>
            <dt>推理模型</dt>
            <dd>{model ? modelLabel(model) : job.model_id}</dd>
            <dt>模型 ID</dt>
            <dd>{job.model_id}</dd>
            <dt>上传文件</dt>
            <dd>
              {job.filename}　·　{date(job.created_at)}
            </dd>
          </dl>
        )}
        <div className={css.actions}>
          {job && song && (
            <Link className="text-link" href={songDetailPath(song.id)}>
              <Disc3 size={15} />
              原曲详情
            </Link>
          )}
          {job?.status === "completed" && (
            <Link className="outline" href={"/?job=" + job.id + "#preview"}>
              去工作台对比版本 <ArrowUpRight size={15} />
            </Link>
          )}
          {!job && song && (
            <Link
              className="outline"
              href={{ pathname: "/", query: { song: song.id } }}
            >
              <WandSparkles size={15} />
              在工作台推理
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}
