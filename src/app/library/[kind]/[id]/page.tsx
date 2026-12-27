import { notFound } from "next/navigation";
import { Detail } from "@/components/library/Detail";
export const metadata = { title: "曲目详情" };

export default async function Page({
  params,
}: {
  params: Promise<{ kind: string; id: string }>;
}) {
  const { kind, id } = await params;
  if (kind !== "songs" && kind !== "jobs") notFound();
  return <Detail key={kind + id} kind={kind} id={id} />;
}
