"use client";
import { useState } from "react";
import {
  ArrowRight,
  BookOpenCheck,
  Check,
  GitFork,
  RefreshCw,
  Search,
  Waypoints,
} from "lucide-react";
import { message, useFeed, useRuns } from "@/hooks/useFeed";
import { publicationLog, models, release } from "@/lib/api/client";
import {
  catalog,
  managedPublications,
  matches,
  representative,
  selectedBatch,
  selectedRevision,
  type RouteRevision,
} from "@/lib/models/catalog";
import { routeOf, statusNames } from "@/lib/models/routes";
import { modelLabel } from "@/lib/studio";
import { Notice, Loading } from "@/components/layout/Notice";
import type { Model, ReleaseAction, Run } from "@/types/studio";
import { LiveTraining } from "@/components/training/LiveTraining";
import { TrainingBatch } from "./TrainingBatch";
import { RouteList } from "./RouteList";
import { TrainingList } from "./TrainingList";
import { Publications } from "./Publications";
import css from "./Registry.module.css";

export function Registry({
  initialModel = "",
  initialRun = "",
  initialRoute = "",
  initialQuery = "",
  initialStatus = "",
}: {
  initialModel?: string;
  initialRun?: string;
  initialRoute?: string;
  initialQuery?: string;
  initialStatus?: string;
}) {
  const releases = useFeed(models);
  const training = useRuns();
  const log = useFeed(publicationLog);
  const feeds = [releases, training, log];
  const refresh = () => feeds.forEach((feed) => feed.refresh());
  const [routeId, route] = useState(initialRoute);
  const [expanded, expand] = useState(true);
  const [selected, select] = useState(initialModel);
  const [selectedRun, selectRun] = useState(initialModel ? "" : initialRun);
  const [query, search] = useState(initialQuery);
  const [status, filter] = useState(
    Object.hasOwn(statusNames, initialStatus) ? initialStatus : "",
  );
  const [waiting, wait] = useState("");
  const [warning, warn] = useState("");
  const [success, confirmResult] = useState("");
  const all = (releases.data ?? []).filter(routeOf);
  const runs = (training.data ?? []).filter(routeOf);
  const entries = catalog(all, runs, query, status);
  const filtering = !!(query.trim() || status);
  const choices = entries.filter(
    (e) =>
      !filtering ||
      e.revisions.length ||
      (!status && matches(query, e.route.title, e.route.id, e.route.subtitle)),
  );
  const current =
    choices.find((e) =>
      e.groups.some((b) => b.checkpoints.some((m) => m.id === selected)),
    ) ??
    entries.find((e) => e.route.id === routeId) ??
    choices.find((e) => e.groups.some((b) => representative(b).is_default)) ??
    choices.find((e) => e.groups.some((b) => b.run?.status === "running")) ??
    choices.find((e) => e.revisions.length) ??
    choices[0];
  const active = routeId === "ledger" ? routeId : current?.route.id;
  const revision = current && selectedRevision(current, selected, selectedRun);
  const batch =
    revision &&
    (revision.groups.find((g) => g.checkpoints[0].run === selectedRun) ??
      selectedBatch(revision, selected) ??
      revision.groups[0]);
  const model = batch && representative(batch, selected);
  const pending =
    !batch && revision
      ? (revision.pending.find((r) => r.run === selectedRun) ??
        revision.pending[0])
      : undefined;
  const config = model?.config?.model ?? pending?.plan?.recipe?.model;
  const counts = all.filter(
    (m) => m.available && m.status === "published" && m.stage !== "planner",
  ).length;
  const error = feeds.find((feed) => feed.error)?.error;

  function navigate(
    id: string,
    target?: Model | Run,
    q = query,
    state = status,
  ) {
    const model = target && "id" in target ? target.id : "";
    const run = target && !model ? target.run : "";
    expand(true);
    route(id);
    select(model);
    selectRun(run);
    search(q);
    filter(state);
    confirmResult("");
    warn("");
    const params = new URLSearchParams();
    if (model) params.set("model", model);
    else if (id) params.set("route", id);
    if (run) params.set("run", run);
    if (q) params.set("q", q);
    if (state) params.set("status", state);
    window.history.replaceState(
      null,
      "",
      "/models" + (params.size ? "?" + params : ""),
    );
  }

  async function update(m: Model, action: ReleaseAction) {
    const label = modelLabel(m);
    if (
      action === "archive" &&
      !confirm("撤下 " + label + "？已有谱面和权重文件将保留。")
    )
      return;
    wait(m.id);
    warn("");
    confirmResult("");
    try {
      const changed = await release(m.id, action);
      confirmResult(
        label +
          " " +
          (action === "default" ? "已设为默认" : statusNames[changed.status]),
      );
      releases.refresh();
      log.refresh();
    } catch (e) {
      warn(message(e));
    } finally {
      wait("");
    }
  }
  const openModel = (model: Model) => navigate("", model);
  function openRevision(next: RouteRevision) {
    const group = selectedBatch(next, selected) ?? next.groups[0];
    if (group) openModel(representative(group, selected));
    else if (next.pending[0]?.route)
      navigate(next.pending[0].route, next.pending[0]);
  }
  function toggleRoute(id: string) {
    if (id === active) expand(!expanded);
    else navigate(id);
  }
  const ledger = () => {
    navigate("ledger", undefined, "", "");
  };
  return (
    <>
      <div className={css.tools}>
        <label className={css.search}>
          <Search size={17} />
          <input
            type="search"
            aria-label="搜索路线、版本、数据集、批次或轮次"
            value={query}
            placeholder="搜索路线、版本、批次或轮次，如 E210"
            onChange={(e) => {
              navigate("", undefined, e.target.value);
            }}
          />
        </label>
        <select
          aria-label="发布状态"
          value={status}
          onChange={(e) => {
            navigate("", undefined, query, e.target.value);
          }}
        >
          <option value="">全部状态</option>
          {Object.entries(statusNames).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
        <small>
          {all.length} 份权重　·　{counts} 个可推理版本
        </small>
        <button className="outline" onClick={refresh}>
          <RefreshCw size={14} />
          刷新
        </button>
      </div>
      <Notice error={warning || error} retry={error ? refresh : undefined} />
      {success && (
        <p className="success" role="status">
          <Check size={16} />
          {success}
        </p>
      )}
      {releases.data &&
        initialModel &&
        selected === initialModel &&
        !all.some((m) => m.id === initialModel) && (
          <Notice error="指定版本尚未纳入管理或已不存在。" />
        )}
      <LiveTraining runs={runs} disconnected={!!training.error} />
      <div className={css.shell}>
        <aside className={"card " + css.side}>
          <h2>
            <GitFork />
            技术路线
          </h2>
          <RouteList
            entries={entries}
            active={active}
            expanded={expanded}
            selected={revision}
            filtering={filtering}
            loaded={!!releases.data}
            toggle={toggleRoute}
            choose={openRevision}
          />
          <div className={css.more}>
            <button aria-pressed={active === "ledger"} onClick={ledger}>
              <BookOpenCheck size={17} />
              发布记录
            </button>
          </div>
        </aside>
        <div className={css.content}>
          {active === "ledger" ? (
            <Publications
              data={
                log.data && releases.data
                  ? managedPublications(log.data, all)
                  : undefined
              }
              models={all}
              choose={openModel}
            />
          ) : !releases.data && !error ? (
            <Loading />
          ) : current ? (
            <>
              <section className={"card " + css.panel}>
                <div className={css.topline}>
                  <h2>
                    <Waypoints />
                    {current.route.title}
                  </h2>
                  {revision && (
                    <div className={css.inline}>
                      <small>
                        {revision.family} · {revision.version}
                      </small>
                      <a className="text-link" href="#training-batches">
                        查看训练批次 ↓
                      </a>
                    </div>
                  )}
                </div>
                <div className={css.flow}>
                  {current.route.steps.map((s, i) => (
                    <span key={s}>
                      {i > 0 && <ArrowRight size={15} />}
                      <b>{s}</b>
                    </span>
                  ))}
                </div>
                <p>{current.route.summary}</p>
                {config && (
                  <div className={css.specs}>
                    {config.encoder && (
                      <span>
                        编码器 <b>{config.encoder.toUpperCase()}</b>
                      </span>
                    )}
                    {config.encoder_layers != null && (
                      <span>
                        编码层数 <b>{config.encoder_layers}</b>
                      </span>
                    )}
                    {config.decoder_layers != null && (
                      <span>
                        解码层数 <b>{config.decoder_layers}</b>
                      </span>
                    )}
                    {config.dim != null && (
                      <span>
                        模型宽度 <b>{config.dim}</b>
                      </span>
                    )}
                    {config.heads != null && (
                      <span>
                        注意力头数 <b>{config.heads}</b>
                      </span>
                    )}
                    {config.difficulty_fusion === "adaln" && (
                      <span>
                        定数调制 <b>AdaLN</b>
                      </span>
                    )}
                  </div>
                )}
              </section>
              {revision ? (
                <>
                  {pending ? (
                    <TrainingBatch pending={pending} />
                  ) : (
                    batch &&
                    model && (
                      <TrainingBatch
                        group={batch}
                        model={model}
                        choose={openModel}
                        update={update}
                        waiting={waiting}
                      />
                    )
                  )}
                  <TrainingList
                    key={revision.id}
                    revision={revision}
                    active={batch}
                    selected={model?.id ?? ""}
                    choose={openModel}
                  />
                </>
              ) : releases.data ? (
                <div className="card empty">
                  {filtering
                    ? "此路线暂无匹配的模型权重"
                    : "此路线暂无已保存的模型权重"}
                </div>
              ) : null}
            </>
          ) : (
            <div className="card empty">没有匹配的模型版本</div>
          )}
        </div>
      </div>
    </>
  );
}
