"use client";
import { useEffect, useState, useCallback } from "react";
import { jobs, runs } from "@/lib/api/client";
import type { Job, Run } from "@/types/studio";
import { busy } from "@/lib/studio";

export const message = (error: unknown) =>
  error instanceof Error ? error.message : "无法连接本机服务，请稍后重试。";

/** Only one outstanding request per feed. Retain successful snapshots during a reconnect. */
export function useFeed<T>(
  fetcher: (signal: AbortSignal) => Promise<T>,
  interval: number | ((value: T) => number) = 10000,
) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState("");
  const [key, reload] = useState(0);
  const refresh = useCallback(() => reload((k) => k + 1), []);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const controller = new AbortController();
    const load = async () => {
      let delay = 5000;
      try {
        const value = await fetcher(controller.signal);
        if (controller.signal.aborted) return;
        setData(value);
        setError("");
        delay = typeof interval === "number" ? interval : interval(value);
      } catch (e) {
        if (!controller.signal.aborted) setError(message(e));
      }
      if (!controller.signal.aborted && delay > 0)
        timer = setTimeout(load, delay);
    };
    void load();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [key, fetcher, interval]);
  return { data, error, refresh };
}
const jobDelay = (data: Job[]) => (data.some(busy) ? 1250 : 9000);
export const useJobs = () => useFeed(jobs, jobDelay);

export const runDelay = (data: Run[]) =>
  data.some((r) => r.status === "running") ? 5000 : 10000;
export const useRuns = () => useFeed(runs, runDelay);
