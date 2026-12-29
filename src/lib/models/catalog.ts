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
    const id = revisionKey(model) + "/" + model.run;
    if (!grouped.has(id))
      grouped.set(id, {
        id,
        run: runs.find(
          (r) => r.run === model.run && revisionKey(r) === revisionKey(model),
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

// The API computes version from the network, audio settings and vocabulary,
// including for training runs that have not saved their first checkpoint yet.
export type RouteRevision = {
  id: string;
  family: string;
  version: string;
  groups: Batch[];
  pending: Run[];
};
const revisionKey = (item: Model | Run) =>
  [item.route, item.stage, item.architecture, item.version].join("/");

function routeRevisions(groups: Batch[], models: Model[], runs: Run[]) {
  const firstSeen = new Map<string, number>();
  function recordDate(key: string, date?: string | null) {
    if (!date) return;
    const stamp = Date.parse(date);
    if (Number.isFinite(stamp))
      firstSeen.set(key, Math.min(stamp, firstSeen.get(key) ?? Infinity));
  }
  for (const model of models) recordDate(revisionKey(model), model.created);
  const versions = new Map<string, RouteRevision>();
  function revisionFor(item: Model | Run) {
    const id = revisionKey(item);
    const existing = versions.get(id);
    if (existing) return existing;
    const revision: RouteRevision = {
      id,
      family: item.architecture,
      version: item.version,
      groups: [],
      pending: [],
    };
    versions.set(id, revision);
    return revision;
  }
  for (const group of groups)
    revisionFor(group.checkpoints[0]).groups.push(group);
  // The training feed may arrive before a run saves its first checkpoint.
  const saved = new Set(models.map((model) => model.run));
  for (const run of runs) {
    if (saved.has(run.run)) continue;
    const revision = revisionFor(run);
    revision.pending.push(run);
    if (!revision.groups.length) recordDate(revision.id, run.started_at);
  }
  return [...versions.entries()]
    .sort(
      ([a], [b]) =>
        (firstSeen.get(b) ?? 0) - (firstSeen.get(a) ?? 0) || a.localeCompare(b),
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
    const matchItem = (item: Model | Run) =>
      matchRoute ||
      matches(
        query,
        item.architecture,
        item.stage ?? "",
        item.run,
        ("id" in item ? item.dataset : item.plan?.dataset) ?? "",
        names.get(item.run) ?? "",
        item.version,
        batchTitle(item),
        ...("id" in item ? [item.id, "E" + item.epoch] : []),
      );
    const local = approved.filter(
      (m) => (!status || m.status === status) && matchItem(m),
    );
    const groups = batches(local, runs);
    const visibleRuns = status
      ? []
      : runs.filter((run) => routeOf(run) === route && matchItem(run));
    const revisions = routeRevisions(groups, approved, visibleRuns);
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

export function selectedRevision(
  entry: RouteEntry,
  modelId: string,
  runName = "",
) {
  if (runName) {
    const pinned = entry.revisions.find(
      (revision) =>
        revision.pending.some((run) => run.run === runName) ||
        revision.groups.some((group) => group.checkpoints[0].run === runName),
    );
    if (pinned) return pinned;
  }
  const batch = selectedBatch(entry, modelId);
  return batch
    ? entry.revisions.find((revision) => revision.groups.includes(batch))
    : entry.revisions[0];
}
