import { BookOpenCheck, ChevronRight } from "lucide-react";
import { date, modelLabel } from "@/lib/studio";
import { Loading } from "@/components/layout/Notice";
import type { Publication } from "@/types/models";
import type { Model } from "@/types/studio";
import css from "./Registry.module.css";

const labels = {
  "register:published": "导入并发布",
  publish: "发布",
  archive: "撤下",
  default: "设为默认",
};
export function Publications({
  data,
  models,
  choose,
}: {
  data?: Publication[];
  models: Model[];
  choose: (m: Model) => void;
}) {
  return (
    <section className={"card " + css.panel}>
      <h2>
        <BookOpenCheck />
        发布记录
      </h2>
      <p>仅展示已纳入管理的版本。点击记录可回到对应批次和轮次。</p>
      {!data && <Loading />}
      {data?.length === 0 && <p>暂无发布记录</p>}
      {data?.map((event) => {
        const m = models.find((m) => m.id === event.model_id);
        return (
          <button
            key={event.sequence}
            className={css.log}
            disabled={!m}
            onClick={() => m && choose(m)}
          >
            <span
              className={
                "status " +
                (event.action === "default"
                  ? "running"
                  : event.action === "archive"
                    ? ""
                    : "published")
              }
            >
              {labels[event.action]}
            </span>
            <span>{m ? modelLabel(m) : event.model_id}</span>
            <small>{date(event.at)}</small>
            <ChevronRight size={15} />
          </button>
        );
      })}
    </section>
  );
}
