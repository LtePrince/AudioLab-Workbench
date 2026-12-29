import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Generator } from "@/components/studio/Generator";
import { PreviewSettingsProvider } from "@/hooks/usePreviewSettings";
import {
  initialDifficulty,
  readyModels,
  modelLabel,
  time,
  title,
  normalizeChart,
  validateFile,
} from "@/lib/studio";
import {
  seek,
  viewport,
  activeNotes,
  fieldWidth,
} from "@/lib/visualization/score";
import { noteKinds, notesByType, drawNote } from "@/lib/visualization/sakura";
import type { Model, Chart, Note } from "@/types/studio";

const release: Model = {
  id: "test",
  architecture: "AL",
  epoch: 1,
  version: "v0.1.0",
  run: "trial",
  status: "published",
  sha256: "sha",
  metrics: null,
  is_default: false,
  available: true,
};
test("The target slider preserves an explicit zero and never clamps unknown ratings", () => {
  for (const value of [undefined, NaN, Infinity, -1, 20.1]) {
    assert.equal(initialDifficulty(value), "");
  }
  assert.equal(initialDifficulty(0), "0.0");
  assert.equal(initialDifficulty(13.3), "13.3");
  assert.equal(initialDifficulty(16), "16.0");
  assert.equal(initialDifficulty(20), "20.0");
});
test("The target difficulty slider is only enabled for the selected AdaLN model", () => {
  const conditioned: Model = {
    ...release,
    id: "conditional",
    config: {
      model: { difficulty_embedding: "mlp", difficulty_fusion: "adaln" },
    },
  };
  const plain: Model = {
    ...release,
    id: "unconditional",
    config: {
      model: { difficulty_embedding: "none", difficulty_fusion: "none" },
    },
  };
  const render = (model: Model) =>
    renderToStaticMarkup(
      createElement(PreviewSettingsProvider, {
        children: createElement(Generator, {
          initialModel: model.id,
          models: [conditioned, release, plain],
          onCreated: () => {},
          running: false,
          error: "",
          reload: () => {},
        }),
      }),
    );
  for (const baseline of [release, plain]) {
    const html = render(baseline);
    assert.match(html, /目标定数/);
    assert.match(html, /id="difficulty"[^>]*type="range"[^>]*disabled/);
    assert.match(html, /<output for="difficulty"[^>]*>暂不支持<\/output>/);
    assert.doesNotMatch(html, /id="density"|固定密度/);
  }
  const html = render(conditioned);
  assert.match(html, /目标定数/);
  assert.match(
    html,
    /id="difficulty"[^>]*type="range"[^>]*min="0"[^>]*max="20"[^>]*step="0.1"/,
  );
  assert.match(html, /<output for="difficulty"[^>]*>拖动选择<\/output>/);
  assert.doesNotMatch(html, /id="difficulty"[^>]*disabled|id="density"/);
  assert.match(html, /id="bpm"/);
});
test("Only published and available checkpoints are selectable, default first", () => {
  const list: Model[] = [
    { ...release, status: "draft" },
    { ...release, id: "a" },
    { ...release, id: "b", available: false },
    { ...release, id: "c", is_default: true },
    { ...release, id: "d", status: "archived" },
  ];
  assert.deepEqual(
    readyModels(list).map((m) => m.id),
    ["c", "a"],
  );
  assert.equal(list[0].status, "draft");
  assert.equal(modelLabel(release), "AL · v0.1.0 · E1 · trial");
  assert.notEqual(
    modelLabel(release),
    modelLabel({ ...release, run: "trial2" }),
  );
});
test("Uploaded filename, empty file, size cap and allowed extensions", () => {
  assert.equal(validateFile({ name: "夕焼け.OGG", size: 128 * 1024 ** 2 }), "");
  assert.match(validateFile({ name: "x.wav", size: 0 }), /为空/);
  assert.match(
    validateFile({ name: "x.mp3", size: 128 * 1024 ** 2 + 1 }),
    /128 MiB/,
  );
  assert.match(validateFile({ name: "x.wav.txt", size: 33 }), /WAV/);
  assert.equal(title("a.b.FLAC"), "a.b");
  assert.equal(time(59.99), "00:59");
  assert.equal(time(600), "10:00");
});
const notes: Note[] = [
  { time: 0, lane: 0, end: 0, type: "tap" },
  { time: 0.9, lane: 1, end: 10, type: "hold" },
  { time: 2, lane: 3, end: 2, type: "drag" },
  { time: 3, lane: 2, end: 3, type: "flick" },
];
const chart: Chart = { duration: 10, bpm: 120, notes, layout: "preview" };
test("Result validation excludes invalid events without changing input order", () => {
  const reversed = [...notes].reverse();
  assert.deepEqual(normalizeChart({ ...chart, notes: reversed }).notes, notes);
  assert.equal(reversed[0].time, 3);
  for (const invalid of [
    { time: NaN },
    { lane: 5 },
    { time: -0.01 },
    { type: "hold", end: 0 },
    { type: "hold", end: 11 },
  ]) {
    assert.throws(() =>
      normalizeChart({
        ...chart,
        notes: [{ ...notes[0], ...invalid } as Note],
      }),
    );
  }
});
test("A hold crossing the seek point stays visible across frames", () => {
  assert.deepEqual(activeNotes(notes, 4, 5), [notes[1]]);
  assert.deepEqual(activeNotes(notes, 2, 2.65), notes.slice(1, 3));
});
test("The enlarged falling field keeps the judgement line and pointer in sync", () => {
  const view = viewport(195, 73, 12, 1156, 666, "fall");
  assert.equal(seek(view, 100, view.offset, 195), 73);
  assert.equal(seek(view, 1056, 0, 195), 74.8);
  assert.ok(fieldWidth(1156) > 700);
  assert.ok(fieldWidth(334) <= 334);
  assert.ok(fieldWidth(334) >= 310);
});
test("Compressed full-song notes keep the four legend colors, including holds", () => {
  const painted: string[] = [];
  const context = {
    fillStyle: "",
    fillRect() {
      painted.push(this.fillStyle);
    },
  };
  for (const kind of noteKinds) {
    drawNote(
      context as unknown as CanvasRenderingContext2D,
      kind,
      28,
      2,
      kind === "hold" ? 18 : 0,
      false,
      true,
    );
    assert.equal(painted.at(-1), notesByType[kind].color);
  }
  assert.equal(new Set(noteKinds.map((k) => notesByType[k].color)).size, 4);
  assert.equal(painted.length, 5);
});
test("Timeline bounds, intro, outro, full song and vertical direction", () => {
  const a = viewport(195, 0, 12, 638, 240, "roll");
  assert.equal(seek(a, 38, 0, 195), 0);
  assert.equal(seek(a, 338, 0, 195), 6);
  const b = viewport(195, 192, 12, 638, 240, "roll");
  assert.equal(seek(b, 638, 0, 195), 195);
  assert.equal(seek(b, 900, 0, 195), 195);
  assert.equal(
    seek(viewport(195, 120, 0, 638, 240, "roll"), 338, 0, 195),
    97.5,
  );
  const c = viewport(195, 172, 12, 638, 240, "fall");
  assert.equal(seek(c, 300, 212, 195), 172);
  assert.equal(seek(c, 300, 0, 195), 173.8);
});
