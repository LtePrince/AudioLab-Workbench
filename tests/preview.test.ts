import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PreviewSettings } from "@/components/playback/PreviewSettings";
import { PreviewSettingsProvider } from "@/hooks/usePreviewSettings";
import { DEFAULT_PREVIEW, previewSettings } from "@/lib/preview";
import { activeNotes, seek, viewport } from "@/lib/visualization/score";

test("Falling notes move 50% farther by default and the seek geometry scales with speed", () => {
  const v = (fallSpeed: number) =>
    viewport(195, 10, 12, 640, 404, "fall", { fallSpeed, delayMs: 0 });
  const current = viewport(195, 10, 12, 640, 404, "fall");
  assert.equal(current.span, 1.8);
  const ratio = current.size / current.span / (v(1).size / v(1).span);
  assert.ok(Math.abs(ratio - 1.5) < 1e-10);
  for (const speed of [0.5, 1, 1.5, 2, 4]) {
    const view = v(speed);
    assert.equal(seek(view, 0, view.offset, 195), 10);
    assert.equal(seek(view, 0, view.offset / 2, 195), 10 + 1.35 / speed);
  }
});

test("Delay shifts the note clock and the active Hold, while seeking stays in audio time", () => {
  const hold = { lane: 1, type: "hold", time: 1, end: 2 } as const;
  for (const delayMs of [-250, 250]) {
    const at = 1.5 + delayMs / 1000;
    const view = viewport(10, at, 6, 640, 404, "fall", {
      fallSpeed: 1.5,
      delayMs,
    });
    assert.equal(view.chartAt, 1.5);
    assert.equal(view.chartStart, 1.5);
    assert.deepEqual(
      activeNotes([hold], view.chartStart, view.chartStart + view.span),
      [hold],
    );
    assert.equal(seek(view, 0, view.offset, 10), at);
    const releaseY =
      view.offset - ((hold.end - view.chartStart) * view.size) / view.span;
    assert.equal(seek(view, 0, releaseY, 10), hold.end + delayMs / 1000);
  }
  const intro = viewport(10, 0, 6, 640, 404, "fall", {
    fallSpeed: 1.5,
    delayMs: 250,
  });
  assert.equal(intro.chartAt, -0.25);
  assert.equal(seek(intro, 0, intro.offset, 10), 0);
});

test("Horizontal time labels, full-song bounds and pointer remain on the audio clock", () => {
  for (const seconds of [0, 6, 12, 24]) {
    const base = viewport(120, 30, seconds, 638, 404, "roll");
    const adjusted = viewport(120, 30, seconds, 638, 404, "roll", {
      fallSpeed: 4,
      delayMs: -125,
    });
    assert.equal(adjusted.chartAt, 30.125);
    assert.equal(adjusted.chartStart, base.start + 0.125);
    assert.equal(adjusted.start, base.start);
    assert.equal(adjusted.span, base.span);
    assert.equal(seek(adjusted, 338, 0, 120), seek(base, 338, 0, 120));
  }
});

test("Browser preferences reject invalid values and restore each field independently", () => {
  for (const value of [
    null,
    "bad",
    { fallSpeed: 0, delayMs: Infinity },
    { fallSpeed: 5, delayMs: -1001 },
  ])
    assert.deepEqual(previewSettings(value), DEFAULT_PREVIEW);
  assert.deepEqual(previewSettings({ fallSpeed: 0.5, delayMs: 1000 }), {
    fallSpeed: 0.5,
    delayMs: 1000,
  });
  assert.deepEqual(
    previewSettings({ fallSpeed: 1.6000000000000001, delayMs: "50" }),
    { fallSpeed: 1.6, delayMs: 0 },
  );
  assert.deepEqual(previewSettings({ fallSpeed: NaN, delayMs: -70 }), {
    fallSpeed: 1.5,
    delayMs: -70,
  });
});

test("Preview adjustments are available before generation and cannot submit the form", () => {
  const html = renderToStaticMarkup(
    createElement(PreviewSettingsProvider, {
      children: createElement(PreviewSettings),
    }),
  );
  assert.match(html, /aria-label="下落速度"/);
  assert.match(html, /aria-label="谱面延时"/);
  assert.match(html, /1\.5×/);
  assert.match(html, /0 ms/);
  assert.match(html, /恢复默认/);
  assert.doesNotMatch(html, /<button(?![^>]*type="button")/);
});
