import { test } from "node:test";
import assert from "node:assert/strict";
import type { Model, Run } from "@/types/studio";
import { trainingInfo, trainingRows } from "@/lib/models/trainingBatches";
import type { Publication } from "@/types/models";
import {
  batches,
  catalog,
  headline,
  managedPublications,
  representative,
  selectedBatch,
  selectedRevision,
} from "@/lib/models/catalog";
import {
  batchDescription,
  batchTitle,
  releaseGroups,
  routeOf,
} from "@/lib/models/routes";

function model(epoch: number, props: Partial<Model> = {}): Model {
  return {
    epoch,
    route: "e2e-AR",
    stage: "ar",
    architecture: "e2e-AR · LFR",
    version: "8c6e34b5a0",
    run: "ar-4k-eos-v1",
    sha256: "a".repeat(64),
    id: "ar-4k-eos-v1--e" + String(epoch).padStart(6, "0"),
    available: true,
    status: "draft",
    metrics: null,
    is_default: false,
    ...props,
  };
}
const ar = model(210);
const run: Run = {
  architecture: ar.architecture,
  version: ar.version,
  route: ar.route,
  stage: "ar",
  run: ar.run,
  epoch: 373,
  epochs: 400,
  best_epoch: 210,
  history: [],
  comparison: [],
  updated_at: "",
  status: "running",
};
const old = model(32, {
  architecture: "AL-AR4K",
  route: undefined,
  stage: undefined,
  run: "old",
  id: "old-e0032",
  status: "published",
});
const unknown = model(7, {
  architecture: "e2e-AR · LFR",
  route: "unverified",
  run: "trial",
  id: "trial-e0007",
  status: "published",
});

test("AR batches describe lane limits and conflict rules from the training corpus", () => {
  const projection = {
    version: "static-4k/1",
    max_actions_per_lane: 2,
    count_releases: true,
    hold_priority: "earliest",
    tie_break: "source_order",
  };
  const description = batchDescription(ar, { ...run, projection })!;
  assert.match(description, /每轨同一时刻最多 2 个动作，长按松键计入上限/);
  assert.match(description, /保留先开始的.*优先保留长按.*原谱顺序/);
  assert.match(
    batchDescription(ar, {
      ...run,
      projection: {
        ...projection,
        max_actions_per_lane: 1,
        count_releases: false,
      },
    })!,
    /最多 1 个动作，长按松键不计入上限/,
  );
  assert.doesNotMatch(batchDescription(ar, run)!, /\d|原谱顺序|验证集/);
});

test("All three routes are present and expandable even before any checkpoints", () => {
  const entries = catalog([], [], "", "");
  assert.deepEqual(
    entries.map((e) => e.route.title),
    ["Two-Stage Generation", "E2E AR", "Diffusion"],
  );
  assert.deepEqual(
    entries.map((e) => e.groups),
    [[], [], []],
  );
  assert.ok(
    entries.every((e) => !e.revisions.length && !selectedRevision(e, "")),
  );
  assert.equal(routeOf(run)?.title, "E2E AR");
  assert.equal(routeOf(old), undefined);
  assert.equal(routeOf(unknown), undefined);
  assert.equal(routeOf({ route: "e2e-AR", stage: "joint" }), undefined);
  assert.equal(routeOf({ route: "two-stage", stage: "ar" }), undefined);
  assert.equal(routeOf({ route: "two-stage" }), undefined);
  assert.equal(routeOf({ route: "diffusion", stage: "ar" }), undefined);
});

test("Diffusion is opt-in and does not import historical diffusion weights by name", () => {
  const previous = model(20, {
    architecture: "AL-Diff4K",
    id: "old-diff",
    route: undefined,
    stage: undefined,
  });
  const diffusion = model(7, {
    architecture: "Diffusion · Test",
    id: "diff",
    run: "diff-test",
    route: "diffusion",
    stage: "diffusion",
    version: "abc",
  });
  const entry = catalog([previous, diffusion, ar], [], "Diffusion", "")[2];
  assert.equal(entry.route.id, "diffusion");
  assert.equal(entry.revisions.length, 1);
  assert.deepEqual(entry.revisions[0].groups[0].checkpoints, [diffusion]);
  assert.equal(batchTitle(diffusion), "扩散生成");
  assert.equal(catalog([previous], [], "", "")[2].revisions.length, 0);
});

test("A revision groups its runs and survives training or checkpoint refreshes", () => {
  const first = model(1, { created: "2026-01-01T00:00:00Z" });
  const extra = model(20, {
    run: "second",
    id: "second-20",
    created: "2026-04-01T00:00:00Z",
  });
  const other = model(10, {
    version: "new",
    run: "new",
    id: "new-10",
    created: "2026-02-01T00:00:00Z",
  });
  const sameVersion = model(30, {
    architecture: "e2e-AR · Other",
    version: "new",
    run: "other",
    id: "other-30",
    created: "2026-03-01T00:00:00Z",
  });
  const items = [first, extra, other, sameVersion, ar];
  const get = (items: Model[], q = "") => catalog(items, [run], q, "")[1];
  const entry = get(items);
  assert.equal(selectedBatch(entry, "")?.run, run);
  assert.equal(
    selectedRevision(catalog(items, [], "", "")[1], "")?.family,
    sameVersion.architecture,
  );
  assert.deepEqual(
    entry.revisions.map((r) => r.groups[0].checkpoints[0]),
    [sameVersion, other, first],
  );
  assert.deepEqual(
    selectedRevision(entry, ar.id)?.groups.map((g) =>
      g.checkpoints.map((m) => m.epoch),
    ),
    [[1, 210], [20]],
  );
  assert.deepEqual(selectedRevision(entry, other.id)?.groups[0].checkpoints, [
    other,
  ]);
  const after = get([
    model(400, { created: "2026-05-01T00:00:00Z" }),
    ...items,
  ]);
  assert.deepEqual(
    after.revisions.map((r) => r.id),
    entry.revisions.map((r) => r.id),
  );
  assert.equal(selectedRevision(after, extra.id)?.groups.length, 2);
  const filtered = get(items, "E210");
  assert.equal(filtered.revisions.length, 1);
  assert.deepEqual(filtered.revisions[0].groups[0].checkpoints, [ar]);
});

test("Two-stage checkpoints retain training stage and architecture within one route", () => {
  const models = ["planner", "joint", "arranger"].map((stage) =>
    model(12, {
      route: "two-stage",
      stage,
      architecture: "two-stage · LFR · " + stage,
      run: "trial-" + stage,
      id: stage + "-e000012",
    }),
  );
  const [two, e2e] = catalog([...models, ar], [run], "", "");
  assert.equal(two.groups.length, 3);
  assert.equal(e2e.groups.length, 1);
  assert.equal(e2e.groups[0].run, run);
  assert.match(batchDescription(models[0])!, /只输出起音/);
  assert.match(batchTitle(models[1]), /联合训练/);
  assert.match(batchDescription(models[2])!, /冻结/);
  const metrics = {
    joint_f1: 0.1,
    f1_50: 0.5,
    f1_25: 0.25,
    p_50: 0.51,
    r_50: 0.49,
    ratio: 1.1,
    tail_10s_recall: 0.51,
    gaps_over10s_at_least10ref: 0,
  };
  assert.equal(headline({ ...models[0], metrics }).value, 0.5);
  assert.equal(headline({ ...models[1], metrics }).value, 0.1);
  assert.equal(headline({ ...ar, metrics }).value, 0.1);
});

test("Search, status and publication history cannot bring back unreviewed models", () => {
  const published = model(370, { status: "published" });
  const data = [ar, published, old, unknown];
  const lookup = (q: string, status = "") =>
    catalog(data, [run], q, status).flatMap((e) =>
      e.groups.flatMap((b) => b.checkpoints.map((m) => m.id)),
    );
  assert.deepEqual(lookup("", "published"), [published.id]);
  assert.deepEqual(lookup("AL-AR4K"), []);
  assert.deepEqual(lookup("trial-e0007"), []);
  assert.deepEqual(lookup("e2e ar"), [ar.id, published.id]);
  assert.deepEqual(lookup("AR-4K-EOS"), [ar.id, published.id]);
  assert.deepEqual(lookup("E210"), [ar.id]);
  assert.deepEqual(lookup(published.id), [published.id]);
  const log: Publication[] = [old, published, unknown].map((m, i) => ({
    model_id: m.id,
    action: "publish",
    at: "",
    sequence: i,
  }));
  assert.deepEqual(managedPublications(log, data), [log[1]]);
  // Management visibility does not unpublish or remove generator options.
  assert.deepEqual(
    releaseGroups([old, unknown]).map(([, group]) => group[0]),
    [old, unknown],
  );
});

test("Checkpoint selection, version boundaries and training data survive new saves", () => {
  const items = [model(370), model(80), ar, model(1)];
  const [batch] = batches(items, [{ ...run, version: "old" }, run]);
  assert.equal(batch.run, run);
  assert.deepEqual(
    batch.checkpoints.map((m) => m.epoch),
    [1, 80, 210, 370],
  );
  assert.equal(representative(batch).epoch, 210);
  assert.equal(representative(batch, items[0].id).epoch, 370);
  items[3].status = "published";
  assert.equal(representative(batch).epoch, 1);
  items[1].status = "published";
  items[1].is_default = true;
  assert.equal(representative(batch).epoch, 80);
  assert.equal(
    batches(
      [...items, model(20, { run: "control" }), model(20, { version: "v2" })],
      [run],
    ).length,
    3,
  );
  assert.equal(items[0].epoch, 370);
});

test("Vocabulary versions split identical architectures while grouping runs of the same version", () => {
  const base = {
    ...ar,
    architecture_key: "architecture-a",
    dataset: "corpus-a",
    parent: null,
  };
  const second = {
    ...base,
    id: "b1",
    run: "run-b",
    dataset: "corpus-b",
    version: "vocab-b",
  };
  const post = { ...second, id: "post1", run: "post", parent: second.id };
  const different = {
    ...base,
    id: "c1",
    run: "run-c",
    version: "v3",
    architecture_key: "architecture-c",
  };
  const checkpoints = [
    base,
    { ...base, epoch: 400, id: "continued" },
    second,
    post,
    different,
    unknown,
  ];
  const records: Run[] = [
    {
      ...run,
      architecture_key: base.architecture_key,
      plan: { dataset: base.dataset, parent: null },
      dataset_name: "4k_v1",
      epoch: 400,
      status: "completed",
    },
    {
      ...run,
      architecture_key: base.architecture_key,
      run: second.run,
      version: second.version,
      plan: { dataset: second.dataset, parent: null },
      dataset_name: "4k_v2",
    },
    {
      ...run,
      architecture_key: base.architecture_key,
      run: post.run,
      version: post.version,
      plan: {
        dataset: second.dataset,
        parent: { id: second.id, encoder_only: false },
      },
      dataset_name: "4k_v2",
    },
  ];
  const get = (q = "") => catalog(checkpoints, records, q, "")[1];
  const entry = get();
  assert.equal(entry.revisions.length, 3);
  const revision = selectedRevision(entry, base.id)!;
  const secondRevision = selectedRevision(entry, second.id)!;
  assert.equal(revision.family, secondRevision.family);
  assert.equal(revision.version, base.version);
  assert.equal(secondRevision.version, second.version);
  assert.notEqual(revision.id, secondRevision.id);
  assert.equal(selectedRevision(entry, post.id), secondRevision);
  assert.notEqual(selectedRevision(entry, different.id), revision);
  assert.deepEqual(selectedBatch(secondRevision, post.id)?.checkpoints, [post]);
  assert.deepEqual(
    selectedBatch(revision, base.id)?.checkpoints.map((m) => m.epoch),
    [210, 400],
  );
  assert.deepEqual(
    trainingRows(revision).map((r) => [r.name, r.kind, r.dataset, r.parent]),
    [[base.run, "基模训练", "4k_v1", null]],
  );
  assert.deepEqual(
    trainingRows(secondRevision).map((r) => [
      r.name,
      r.kind,
      r.dataset,
      r.parent,
    ]),
    [
      [post.run, "后训练", "4k_v2", second.id],
      [second.run, "基模训练", "4k_v2", null],
    ],
  );
  assert.deepEqual(
    get(second.version).revisions.map((r) => r.id),
    [secondRevision.id],
  );
  assert.deepEqual(
    get("4k_v2").groups.map((g) => g.run?.run),
    [post.run, second.run],
  );
  assert.equal(get("corpus-b").groups.length, 2);
  assert.equal(get("trial").groups.length, 0);
});
test("Pending runs stay in their version before and after the first checkpoint", () => {
  const architecture_key = "shared-architecture";
  const saved = { ...ar, architecture_key };
  const pending = {
    ...run,
    architecture_key,
    run: "pending",
    epoch: 0,
    plan: { dataset: "abcdefghijklmnop", parent: null },
  };
  const single = {
    ...pending,
    run: "ar-4k-1a-async-v1",
    version: "single-action",
    dataset_name: "4k_single_v1",
  };
  const runs = [
    { ...run, architecture_key },
    pending,
    single,
    { ...pending, run: "unverified", route: "unknown" },
  ];
  const [twoStage, entry, diffusion] = catalog([saved], runs, "", "");
  assert.equal(twoStage.revisions.length, 0);
  assert.equal(diffusion.revisions.length, 0);
  assert.equal(entry.revisions.length, 2);
  const revision = selectedRevision(entry, saved.id)!;
  assert.deepEqual(revision.pending, [pending]);
  const waiting = entry.revisions.find((r) => r.version === single.version)!;
  assert.notEqual(waiting.id, revision.id);
  assert.deepEqual(waiting.groups, []);
  assert.deepEqual(waiting.pending, [single]);
  assert.equal(selectedRevision(entry, saved.id, single.run), waiting);
  assert.deepEqual(
    trainingRows(waiting).map((r) => r.name),
    [single.run],
  );
  const row = trainingRows(revision).find((r) => r.name === pending.run)!;
  assert.equal(row.batch, undefined);
  assert.equal(row.dataset, "abcdefghijkl");
  assert.equal(row.fingerprint, pending.plan.dataset);
  assert.equal(row.kind, "基模训练");
  for (const q of [single.run, single.version, single.dataset_name]) {
    const filtered = catalog([saved], runs, q, "")[1];
    assert.deepEqual(filtered.revisions, [waiting]);
  }
  const drafts = catalog([saved], runs, "", "draft")[1];
  assert.equal(drafts.revisions.length, 1);
  assert.deepEqual(drafts.revisions[0].pending, []);

  const first = model(20, {
    architecture_key,
    id: single.run + "--e000020",
    run: single.run,
    version: single.version,
  });
  const updated = catalog([saved, first], runs, "", "")[1];
  assert.equal(updated.revisions.length, 2);
  const ready = selectedRevision(updated, first.id)!;
  assert.equal(ready.id, waiting.id);
  assert.equal(selectedRevision(updated, saved.id, single.run), ready);
  assert.equal(
    selectedRevision(updated, saved.id, "missing"),
    selectedRevision(updated, saved.id),
  );
  assert.deepEqual(ready.pending, []);
  assert.deepEqual(ready.groups[0].checkpoints, [first]);
  assert.equal(ready.groups[0].run, single);
  assert.equal(selectedRevision(updated, saved.id)?.id, revision.id);
});

test("A route with no saved model can still show its first pending version", () => {
  const entry = catalog([], [run], "", "")[1];
  assert.equal(entry.revisions.length, 1);
  const selected = selectedRevision(entry, "")!;
  assert.equal(selected.version, run.version);
  assert.deepEqual(selected.groups, []);
  assert.deepEqual(selected.pending, [run]);
});
test("Encoder transfers, arranger stages and incomplete provenance remain distinct", () => {
  const encoder = {
    ...run,
    plan: { parent: { id: "encoder", encoder_only: true } },
  };
  assert.equal(trainingInfo(encoder).kind, "编码器迁移");
  assert.equal(
    trainingInfo({
      ...run,
      stage: "arranger",
      plan: { parent: { id: "planner", encoder_only: false } },
    }).kind,
    "编排训练",
  );
  assert.equal(
    trainingInfo(undefined, { ...ar, parent: "some-weight" }).kind,
    "权重初始化",
  );
  assert.equal(
    trainingInfo(undefined, { ...ar, parent: null }).kind,
    "基模训练",
  );
  assert.equal(trainingInfo(undefined, ar).kind, "来源未记录");
});
