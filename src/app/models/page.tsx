import { Hero } from "@/components/layout/Hero";
import { Registry } from "@/components/models/Registry";
export const metadata = { title: "模型版本" };
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{
    model?: string;
    run?: string;
    route?: string;
    q?: string;
    status?: string;
  }>;
}) {
  const params = await searchParams;
  const read = (value: unknown) => (typeof value === "string" ? value : "");
  const model = read(params.model),
    run = read(params.run),
    route = read(params.route);
  const q = read(params.q),
    status = read(params.status);
  return (
    <>
      <Hero
        artwork="brass"
        title="模型版本"
        caption="MODEL LIBRARY"
        subtitle="查看训练进度，按路线和轮次管理模型发布。"
      />
      <Registry
        key={JSON.stringify([model, run, route, q, status])}
        initialModel={model}
        initialRun={run}
        initialRoute={route}
        initialQuery={q}
        initialStatus={status}
      />
    </>
  );
}
