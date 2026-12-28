import { notFound } from "next/navigation";
import { Detail } from "@/components/library/Detail";
import { readSongSegment } from "@/lib/library";
export const metadata = { title: "曲目详情" };

export default async function Page({
  params,
}: {
  params: Promise<{ kind: string; id: string }>;
}) {
  const { kind, id: segment } = await params;
  if (kind !== "songs" && kind !== "jobs") notFound();
  const id = kind === "songs" ? readSongSegment(segment) : segment;
  if (!id) notFound();
  return <Detail key={kind + id} kind={kind} id={id} />;
}
