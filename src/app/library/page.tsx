import { Hero } from "@/components/layout/Hero";
import { Suspense } from "react";
import { Loading } from "@/components/layout/Notice";
import { Library } from "@/components/library/Library";
export const metadata = { title: "曲目库" };
export default function Page() {
  return (
    <>
      <Hero
        title="曲目库"
        caption="TRACK LIBRARY"
        subtitle="浏览原曲与推理记录，听一听不同的编排。"
      />
      <Suspense fallback={<Loading label="读取曲目库" />}>
        <Library />
      </Suspense>
    </>
  );
}
