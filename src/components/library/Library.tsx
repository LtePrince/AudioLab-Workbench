"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import {
  ArrowDownWideNarrow,
  ChevronLeft,
  ChevronRight,
  Disc3,
  History,
  Plus,
  SearchX,
} from "lucide-react";
import { useFeed, useJobs } from "@/hooks/useFeed";
import { models, songs } from "@/lib/api/client";
import {
  defaultFilters,
  filterEntries,
  libraryQuery,
  matchOriginal,
  pageSize,
  rangeError,
  readFilters,
  type Entry,
  type Filters,
  type View,
} from "@/lib/library";
import { Notice, Loading } from "@/components/layout/Notice";
import { CatalogFilters } from "./CatalogFilters";
import { Recording, SongCard } from "./Entries";
import css from "./Library.module.css";

export function Library() {
  const params = useSearchParams();
  const view = params.get("tab") === "jobs" ? "jobs" : "songs";
  return <Catalog key={view} view={view} initial={readFilters(params)} />;
}

function Catalog({ view, initial }: { view: View; initial: Filters }) {
  const catalog = useFeed(songs, 0);
  const history = useJobs();
  const releases = useFeed(models, 0);
  const [filters, setFilters] = useState(initial);
  const listTop = useRef<HTMLDivElement>(null);
  const originals = view === "songs";
  const source = originals ? catalog : history;
  const entries = useMemo<Entry[]>(() => {
    const tracks = catalog.data ?? [];
    if (originals) return tracks.map((song) => ({ song }));
    return (history.data ?? []).map((job) => ({
      job,
      song: matchOriginal(job, tracks),
      model: releases.data?.find((m) => m.id === job.model_id),
    }));
  }, [originals, catalog.data, history.data, releases.data]);
  const results = useMemo(
    () => filterEntries(entries, filters),
    [entries, filters],
  );
  const pages = Math.max(1, Math.ceil(results.length / pageSize));
  const page = Math.min(pages, filters.page);
  const rows = results.slice((page - 1) * pageSize, page * pageSize);
  const query = libraryQuery(view, { ...filters, page });
  function update(change: Partial<Filters>) {
    const next = { ...filters, page: 1, ...change };
    setFilters(next);
    window.history.replaceState(
      null,
      "",
      "/library" + libraryQuery(view, next),
    );
  }
  const toPage = (page: number) => {
    update({ page });
    listTop.current?.scrollIntoView({ block: "start" });
  };
  const invalid = rangeError(filters);
  return (
    <div className={css.catalog}>
      <section className={`card ${css.filters}`}>
        <div className={css.tabs}>
          <nav aria-label="曲目分类">
            <Link
              href="/library"
              onClick={originals ? () => update(defaultFilters) : undefined}
              aria-current={originals ? "page" : undefined}
              scroll={false}
            >
              <Disc3 size={18} />
              原曲 <b>{catalog.data?.length ?? "…"}</b>
            </Link>
            <Link
              href="/library?tab=jobs"
              onClick={!originals ? () => update(defaultFilters) : undefined}
              aria-current={!originals ? "page" : undefined}
              scroll={false}
            >
              <History size={18} />
              推理记录 <b>{history.data?.length ?? "…"}</b>
            </Link>
          </nav>
          {!originals && (
            <Link className="text-link" href="/" aria-label="新建推理">
              <Plus size={16} />
              <span>新建推理</span>
            </Link>
          )}
        </div>
        <CatalogFilters
          originals={originals}
          filters={filters}
          update={update}
        />
      </section>
      <Notice error={catalog.error} retry={catalog.refresh} />
      {!originals && <Notice error={history.error} retry={history.refresh} />}
      <div ref={listTop} className={css.summary}>
        <p aria-live="polite">
          {originals ? "原曲" : "推理记录"}{" "}
          <b>{source.data ? results.length : "…"}</b> {originals ? "首" : "条"}
        </p>
        <label>
          <ArrowDownWideNarrow size={16} />
          <select
            value={filters.sort}
            aria-label="排序方式"
            onChange={(e) => update({ sort: e.target.value })}
          >
            <option value="">{originals ? "默认顺序" : "最新生成"}</option>
            <option value="title">按曲名排序</option>
            <option value="desc">定数从高到低</option>
            <option value="asc">定数从低到高</option>
            <option value="bpm">BPM 从高到低</option>
            <option value="notes">音符数从多到少</option>
          </select>
        </label>
      </div>
      {invalid ? (
        <Notice error={invalid} />
      ) : !source.data && !source.error ? (
        <Loading label="读取曲目" />
      ) : source.data && !rows.length ? (
        <div className="empty card">
          <SearchX size={32} />
          {entries.length
            ? "没有匹配的曲目"
            : originals
              ? "本机还没有原曲"
              : "还没有推理记录"}
          {entries.length ? (
            <button
              type="button"
              className="outline"
              onClick={() => update(defaultFilters)}
            >
              清空筛选
            </button>
          ) : (
            !originals && (
              <Link href="/" className="primary">
                新建推理
              </Link>
            )
          )}
        </div>
      ) : (
        rows.length > 0 && (
          <div className={originals ? css.grid : `card ${css.records}`}>
            {rows.map(({ song, job, model }) =>
              job ? (
                <Recording
                  key={job.id}
                  job={job}
                  song={song}
                  model={model}
                  query={query}
                />
              ) : (
                <SongCard key={song.id} song={song} query={query} />
              ),
            )}
          </div>
        )
      )}
      {pages > 1 && (
        <nav className={css.pager} aria-label="曲目分页">
          <button
            className="outline"
            disabled={page === 1}
            onClick={() => toPage(page - 1)}
            aria-label="上一页"
          >
            <ChevronLeft size={16} />
          </button>
          <select
            aria-label="选择页码"
            value={page}
            onChange={(e) => toPage(Number(e.target.value))}
          >
            {Array.from({ length: pages }, (_, i) => (
              <option key={i} value={i + 1}>
                第 {i + 1} / {pages} 页
              </option>
            ))}
          </select>
          <button
            className="outline"
            disabled={page === pages}
            onClick={() => toPage(page + 1)}
            aria-label="下一页"
          >
            <ChevronRight size={16} />
          </button>
        </nav>
      )}
    </div>
  );
}
