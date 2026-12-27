import { ChevronDown } from "lucide-react";
import {
  representative,
  selectedBatch,
  type RouteEntry,
  type RouteRevision,
} from "@/lib/models/catalog";
import type { Model } from "@/types/studio";
import css from "./Registry.module.css";

type Props = {
  entries: RouteEntry[];
  active?: string;
  expanded: boolean;
  selected?: RouteRevision;
  modelId: string;
  filtering: boolean;
  loaded: boolean;
  toggle: (id: string) => void;
  choose: (model: Model) => void;
};

export function RouteList({
  entries,
  active,
  expanded,
  selected,
  modelId,
  filtering,
  loaded,
  toggle,
  choose,
}: Props) {
  return (
    <nav aria-label="技术路线">
      {entries.map(({ route, revisions }) => {
        const current = active === route.id;
        const open = current && expanded;
        const listId = "versions-" + route.id;
        return (
          <div key={route.id} className={css.route}>
            <button
              className={css.routeHead}
              aria-expanded={open}
              aria-controls={listId}
              aria-current={current ? "true" : undefined}
              onClick={() => toggle(route.id)}
            >
              <span>
                {route.title}
                <small>{route.subtitle}</small>
              </span>
              <em>{loaded ? revisions.length + " 版" : "—"}</em>
              <ChevronDown size={15} aria-hidden="true" />
            </button>
            <div id={listId} hidden={!open} className={css.iterations}>
              {revisions.length ? (
                <ol aria-label={route.title + " 技术迭代"}>
                  {revisions.map((revision) => {
                    const { groups } = revision;
                    const batch = selectedBatch(revision, modelId) ?? groups[0];
                    const model = representative(batch, modelId);
                    const count = groups.reduce(
                      (n, g) => n + g.checkpoints.length,
                      0,
                    );
                    return (
                      <li key={revision.id}>
                        <button
                          aria-current={
                            current && revision === selected
                              ? "true"
                              : undefined
                          }
                          onClick={() => choose(model)}
                        >
                          <strong>{revision.family}</strong>
                          <code>{model.version}</code>
                          <small>
                            {groups.length + revision.pending.length} 批训练 ·{" "}
                            {count} 份权重
                          </small>
                        </button>
                      </li>
                    );
                  })}
                </ol>
              ) : (
                <p>
                  {!loaded
                    ? "等待版本数据"
                    : filtering
                      ? "暂无匹配的迭代"
                      : "暂无已登记的迭代"}
                </p>
              )}
            </div>
          </div>
        );
      })}
    </nav>
  );
}
