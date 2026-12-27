import { useState } from "react";
import { RotateCcw, Search, Tags, X } from "lucide-react";
import { defaultFilters, tagHelp, type Filters } from "@/lib/library";
import css from "./Library.module.css";

type Change = (patch: Partial<Filters>) => void;

function Bounds({
  name,
  low,
  high,
  f,
  update,
}: {
  name: string;
  low: "min" | "bpmMin";
  high: "max" | "bpmMax";
  f: Filters;
  update: Change;
}) {
  return (
    <div className={css.bounds}>
      <span>{name}</span>
      {([low, high] as const).map((key, i) => (
        <label key={key}>
          {i === 1 && <span>–</span>}
          <input
            type="number"
            inputMode="decimal"
            step={name === "BPM" ? 1 : 0.1}
            min={0}
            aria-label={(i === 0 ? "最低" : "最高") + name}
            placeholder={i === 0 ? "最低" : "最高"}
            value={f[key]}
            onChange={(e) => update({ [key]: e.target.value })}
          />
        </label>
      ))}
    </div>
  );
}

export function CatalogFilters({
  originals,
  filters: f,
  update,
}: {
  originals: boolean;
  filters: Filters;
  update: Change;
}) {
  const [expanded, toggle] = useState(f.tags.length > 0);
  const changeTag = (tag: string) =>
    update({
      tags: f.tags.includes(tag)
        ? f.tags.filter((t) => t !== tag)
        : [...f.tags, tag],
    });
  return (
    <>
      <div className={css.inputs}>
        <div className={css.search}>
          <Search size={17} />
          <input
            type="search"
            aria-label={
              originals
                ? "搜索曲名、曲师、谱师或标签"
                : "搜索曲名、文件名、模型或标签"
            }
            placeholder={
              originals
                ? "曲名、曲师、谱师、标签或定数"
                : "曲名、文件名、模型或原谱标签"
            }
            value={f.q}
            onChange={(e) => update({ q: e.target.value })}
          />
          {f.q && (
            <button
              type="button"
              aria-label="清空搜索"
              onClick={() => update({ q: "" })}
            >
              <X size={15} />
            </button>
          )}
        </div>
        {!originals && (
          <select
            aria-label="任务状态"
            value={f.status}
            onChange={(e) => update({ status: e.target.value })}
          >
            <option value="">全部状态</option>
            <option value="completed">已完成</option>
            <option value="running">推理中</option>
            <option value="queued">排队中</option>
            <option value="failed">失败</option>
          </select>
        )}
        <Bounds name="定数" low="min" high="max" f={f} update={update} />
        <Bounds name="BPM" low="bpmMin" high="bpmMax" f={f} update={update} />
        <button
          type="button"
          className={`text-action ${css.reset}`}
          onClick={() => update(defaultFilters)}
        >
          <RotateCcw size={14} />
          重置
        </button>
      </div>
      <div className={css.tags} data-open={expanded}>
        <div className={css.tagTitle}>
          <Tags size={15} />
          {originals ? "标签" : "原谱标签"}
        </div>
        <button
          className={`text-action ${css.mobileTags}`}
          aria-expanded={expanded}
          onClick={() => toggle(!expanded)}
        >
          {expanded ? "收起" : "展开"}
          {f.tags.length > 0 ? " · " + f.tags.length : ""}
        </button>
        <div className={css.chips}>
          {Object.entries(tagHelp).map(([tag, desc]) => (
            <button
              type="button"
              title={desc}
              aria-pressed={f.tags.includes(tag)}
              key={tag}
              onClick={() => changeTag(tag)}
            >
              {tag}
            </button>
          ))}
        </div>
        <select
          value={f.any ? "any" : "all"}
          aria-label="标签匹配方式"
          onChange={(e) => update({ any: e.target.value === "any" })}
        >
          <option value="all">全部符合</option>
          <option value="any">任一符合</option>
        </select>
      </div>
      {f.tags.length > 0 && (
        <small className={css.explain}>
          {f.tags.map((tag) => (
            <span key={tag}>
              <b>{tag}</b>　{tagHelp[tag]}
            </span>
          ))}
        </small>
      )}
    </>
  );
}
