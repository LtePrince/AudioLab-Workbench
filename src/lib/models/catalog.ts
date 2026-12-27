import type { Model, Run } from "@/types/studio";
import type { Publication } from "@/types/models";
import { batchTitle, routeOf, routes } from "./routes";

export type Batch = { id: string; run?: Run; checkpoints: Model[] };
export function representative(batch: Batch, selected?: string) {
  const { checkpoints: items, run } = batch;
  return (
    items.find((m) => m.id === selected) ??
    items.find((m) => m.is_default) ??
    items.find((m) => m.status === "published" && m.available) ??
    items.find((m) => m.epoch === run?.best_epoch) ??
    items[items.length - 1]
  );
}

export function batches(models: Model[], runs: Run[]) {
  const grouped = new Map<string, Batch>();
  for (const model of models) {
    const id = [
      model.route,
      model.stage,
      model.architecture,
      model.version,
      model.run,
    ].join("/");
    if (!grouped.has(id))
      grouped.set(id, {
        id,
        run: runs.find(
          (r) =>
            r.run === model.run &&
            r.architecture === model.architecture &&
            r.version === model.version &&
            r.stage === model.stage &&
            r.route === model.route,
        ),
        checkpoints: [],
      });
    grouped.get(id)!.checkpoints.push(model);
  }
  for (const batch of grouped.values())
    batch.checkpoints.sort((a, b) => a.epoch - b.epoch);
  const order = (batch: Batch) => {
    const m = representative(batch);
    return m.is_default ? 0 : m.status === "published" ? 1 : 2;
  };
  return [...grouped.values()].sort(
    (a, b) => order(a) - order(b) || a.id.localeCompare(b.id),
  );
}

export function headline(m: Model) {
  const score = m.metrics;
  return m.stage !== "planner" && score?.joint_f1 != null
    ? { label: "联合 F1", value: score.joint_f1 }
    : { label: "起点 F1", value: score?.f1_50 };
}

export const matches = (query: string, ...values: string[]) =>
  values.join(" ").toLowerCase().includes(query.trim().toLowerCase());

export function managedPublications(log: Publication[], models: Model[]) {
  const visible = new Set(models.filter(routeOf).map((m) => m.id));
  return log.filter((event) => visible.has(event.model_id));
}

// A vocabulary change can give the same architecture a different weight version.
// Keep that version in the batch key so checkpoints never cross training runs.
export type RouteRevision = {
  id: string;
  family: string;
  groups: Batch[];
  pending: Run[];
};
const architectureKey = (item: Model | Run) =>
  [
    item.route,
    item.stage,
    item.architecture,
    item.architecture_key ?? item.version,
  ].join("/");

function routeRevisions(groups: Batch[], models: Model[], runs: Run[]) {
  const firstSaved = new Map<string, number>();
  for (const model of models) {
    if (!model.created) continue;
    const key = architectureKey(model);
    const stamp = Date.parse(model.created);
    if (Number.isFinite(stamp))
      firstSaved.set(key, Math.min(stamp, firstSaved.get(key) ?? Infinity));
  }
  const versions = new Map<string, RouteRevision>();
  for (const group of groups) {
    const m = group.checkpoints[0];
    const key = architectureKey(m);
    if (!versions.has(key)) {
      versions.set(key, {
        id: key,
        family: m.architecture,
        groups: [],
        pending: [],
      });
    }
    versions.get(key)!.groups.push(group);
  }
  // The training feed may arrive before a run saves its first checkpoint.
  const saved = new Set(models.map((model) => model.run));
  for (const run of runs) {
    if (!saved.has(run.run))
      versions.get(architectureKey(run))?.pending.push(run);
  }
  return [...versions.entries()]
    .sort(
      ([a], [b]) =>
        (firstSaved.get(b) ?? 0) - (firstSaved.get(a) ?? 0) ||
        a.localeCompare(b),
    )
    .map(([, revision]) => revision);
}

export function catalog(
  models: Model[],
  runs: Run[],
  query: string,
  status: string,
) {
  const names = new Map(runs.map((r) => [r.run, r.dataset_name]));
  return routes.map((route) => {
    const matchRoute = matches(query, route.title, route.subtitle, route.id);
    const approved = models.filter((m) => routeOf(m) === route);
    const local = approved.filter(
      (m) =>
        (!status || m.status === status) &&
        (matchRoute ||
          matches(
            query,
            m.architecture,
            m.stage ?? "",
            m.run,
            m.dataset ?? "",
            names.get(m.run) ?? "",
            m.id,
            m.version,
            "E" + m.epoch,
            batchTitle(m),
          )),
    );
    const groups = batches(local, runs);
    const revisions = routeRevisions(
      groups,
      approved,
      query.trim() || status ? [] : runs,
    );
    return { route, groups, revisions };
  });
}
export type RouteEntry = ReturnType<typeof catalog>[number];

export function selectedBatch(
  entry: RouteEntry | RouteRevision,
  modelId: string,
) {
  return (
    entry.groups.find((g) => g.checkpoints.some((m) => m.id === modelId)) ??
    entry.groups.find((g) => representative(g).is_default) ??
    entry.groups.find((g) => representative(g).status === "published") ??
    entry.groups.find((g) => g.run?.status === "running")
  );
}

export function selectedRevision(entry: RouteEntry, modelId: string) {
  const batch = selectedBatch(entry, modelId);
  return batch
    ? entry.revisions.find((revision) => revision.groups.includes(batch))
    : entry.revisions[0];
}
