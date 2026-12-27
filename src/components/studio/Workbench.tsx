"use client";
import { useRef, useState } from "react";
import { useFeed, useJobs } from "@/hooks/useFeed";
import { models } from "@/lib/api/client";
import { busy } from "@/lib/studio";
import { Generator } from "@/components/studio/Generator";
import { JobList } from "@/components/library/JobList";
import { Preview } from "@/components/playback/Preview";
import type { Job } from "@/types/studio";
import styles from "./Workbench.module.css";

export function Workbench({
  initialJob,
  initialSong,
  initialModel,
}: {
  initialJob?: string;
  initialSong?: string;
  initialModel?: string;
}) {
  const releases = useFeed(models);
  const history = useJobs();
  const [selected, select] = useState(initialJob ?? "");
  const [created, save] = useState<Job>();
  const stage = useRef<HTMLDivElement>(null);
  const rows = history.data;
  const active =
    rows?.find((j) => j.id === selected) ??
    created ??
    rows?.find((j) => j.status !== "failed") ??
    rows?.[0];
  const submitted = rows?.find((j) => j.id === created?.id) ?? created;
  const reveal = (id: string) => {
    select(id);
    stage.current?.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
      block: "start",
    });
  };
  return (
    <>
      <div className={`workspace ${styles.controls}`}>
        <Generator
          initialModel={initialModel}
          initialSong={initialSong}
          models={releases.data}
          error={releases.error}
          reload={releases.refresh}
          running={!!submitted && busy(submitted)}
          onCreated={(job) => {
            save(job);
            history.refresh();
            reveal(job.id);
          }}
        />
        <JobList
          recent
          jobs={rows?.slice(0, 4)}
          models={releases.data}
          selected={active?.id}
          error={history.error}
          refresh={history.refresh}
          onSelect={reveal}
        />
      </div>
      <div ref={stage} id="preview" className={`stage ${styles.stage}`}>
        <Preview
          jobs={rows}
          onSelect={select}
          models={releases.data}
          job={active}
          loading={!rows && !history.error && !active}
        />
      </div>
    </>
  );
}
