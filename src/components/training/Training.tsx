"use client";
import { useState } from "react";
import { RefreshCw } from "lucide-react";
import { RunProgress } from "./RunProgress";
import { LfrComparison } from "./LfrComparison";
import { lfrTiming, sweepPhase } from "@/lib/models/lfr";
import { Curves } from "./Curves";
import { useRuns } from "@/hooks/useFeed";
import { routeOf } from "@/lib/models/routes";
import type { Run } from "@/types/studio";
import { Notice, Loading } from "@/components/layout/Notice";

import { Comparison } from "./Comparison";

export function Training({ initialRun = "" }: { initialRun?: string }) {
  const { data, error, refresh } = useRuns();
  const [id, select] = useState(initialRun);
  const run =
    data?.find((r) => r.run === id) ??
    data?.find((r) => r.status === "running") ??
    data?.[0];
  // Parallel runs can swap last-updated order at every poll.
  if (!id && run?.status === "running") select(run.run);
  return (
    <>
      <div className="toolbar">
        <select
          aria-label="选择训练批次"
          value={run?.run ?? ""}
          disabled={!data?.length}
          onChange={(e) => select(e.target.value)}
        >
          {!data?.length && <option value="">暂无批次</option>}
          {data?.map((r) => (
            <option key={r.run} value={r.run}>
              {r.architecture === "AL-Planner4K-LFR"
                ? "LFR · " + lfrTiming(r).short
                : (routeOf(r)?.title ?? r.architecture) +
                  " · " +
                  r.version}{" "}
              · {r.run}
              {r.status === "running" ? "（训练中）" : ""}
            </option>
          ))}
        </select>
        <button className="outline push" onClick={refresh}>
          <RefreshCw size={14} />
          刷新
        </button>
      </div>
      <Notice error={error} retry={refresh} />
      {!data && !error && <Loading />}
      {data?.length === 0 && (
        <div className="empty card">
          暂无训练记录。使用后端 CLI 启动训练后，在这里查看进度。
        </div>
      )}
      {run && (
        <>
          <section className="card training">
            <RunProgress run={run} disconnected={!!error} />
            <Curves key={run.run} run={run} />
          </section>
          <LfrComparison
            key={sweepPhase(run)}
            runs={data ?? []}
            active={run}
            choose={select}
          />
          <Comparison key={run.run} run={run} />
        </>
      )}
    </>
  );
}
