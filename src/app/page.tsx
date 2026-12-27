import { Hero } from "@/components/layout/Hero";
import { Workbench } from "@/components/studio/Workbench";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ job?: string; song?: string; model?: string }>;
}) {
  const params = await searchParams;
  const model = typeof params.model === "string" ? params.model : undefined;
  const job =
    typeof params.job === "string" && /^[\da-f]{32}$/.test(params.job)
      ? params.job
      : undefined;
  const song =
    typeof params.song === "string" && /^[\da-f]{20}$/.test(params.song)
      ? params.song
      : undefined;
  return (
    <>
      <Hero
        large
        title="谱面工作台"
        caption="RHYTHM STUDIO"
        subtitle="把喜欢的旋律，写成指尖的节奏。"
      />
      <Workbench
        key={JSON.stringify([job, song, model])}
        initialModel={model}
        initialJob={job}
        initialSong={song}
      />
    </>
  );
}
