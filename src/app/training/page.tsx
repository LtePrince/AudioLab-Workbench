import { Hero } from "@/components/layout/Hero";
import { Training } from "@/components/training/Training";
export const metadata = { title: "训练记录" };
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ run?: string }>;
}) {
  const { run } = await searchParams;
  return (
    <>
      <Hero
        artwork="riverside"
        title="训练记录"
        caption="TRAINING LOG"
        subtitle="跟踪训练进度和验证损失，比较不同轮次的自由生成表现。"
      />
      <Training key={run} initialRun={run} />
    </>
  );
}
