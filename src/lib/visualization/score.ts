import type { Chart, Note } from "@/types/studio";
import { DEFAULT_PREVIEW, type PreviewSettings } from "@/lib/preview";
import { time } from "@/lib/studio";
import { drawNote, notesByType } from "./sakura";

export type View = "roll" | "fall";
const KEYS = ["D", "F", "J", "K"];
const FLASH = 0.12;
const FALL_SECONDS = 2.7; // Time to reach the judgement line at 1×.
export interface Viewport {
  start: number;
  chartStart: number;
  chartAt: number;
  span: number;
  offset: number;
  size: number;
  vertical: boolean;
}

export function viewport(
  duration: number,
  at: number,
  seconds: number,
  width: number,
  height: number,
  view: View,
  { fallSpeed, delayMs } = DEFAULT_PREVIEW,
): Viewport {
  const vertical = view === "fall";
  const span = vertical
    ? FALL_SECONDS / fallSpeed
    : Math.min(duration, seconds || duration);
  const start = vertical
    ? at
    : Math.min(duration - span, Math.max(0, at - span * 0.19));
  // A positive delay puts the chart behind the audio. Keep negative intro
  // times so the first note can approach the line before the chart begins.
  const delay = delayMs / 1000;
  const offset = vertical ? height - (height < 300 ? 28 : 44) : 38;
  return {
    start,
    chartStart: start - delay,
    chartAt: at - delay,
    span,
    offset,
    size: Math.max(1, vertical ? offset : width - offset),
    vertical,
  };
}
export function seek(v: Viewport, x: number, y: number, duration: number) {
  const t =
    v.start + ((v.vertical ? v.offset - y : x - v.offset) / v.size) * v.span;
  return Math.max(0, Math.min(duration, t));
}
export function activeNotes(notes: Note[], start: number, stop: number) {
  const visible: Note[] = [];
  for (const note of notes) {
    if (note.time > stop) break;
    if (note.end >= start - FLASH) visible.push(note);
  }
  return visible;
}

export function fieldWidth(width: number) {
  return Math.min(
    width - (width < 480 ? 8 : 36),
    Math.max(540, Math.min(width * 0.68, 860)),
  );
}

function feedback(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  note: Note,
  at: number,
) {
  const color = notesByType[note.type].color;
  const progress = Math.min(1, (at - note.time) / FLASH);
  const glow = ctx.createLinearGradient(0, y - 65, 0, y);
  glow.addColorStop(0, color + "00");
  glow.addColorStop(1, color + "6e");
  ctx.fillStyle = glow;
  ctx.fillRect(x - width / 2, y - 65, width, 65);
  if (progress === 1) return;
  ctx.fillStyle = "#fff8fc";
  ctx.globalAlpha = 1 - progress;
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      ctx.save();
      ctx.translate(
        x + side * (width * 0.16 + progress * width * (i + 1) * 0.107),
        y - 6 - progress * (40 - i * 9),
      );
      ctx.rotate(Math.PI / 4 + progress);
      ctx.fillRect(-2, -2, 4, 4);
      ctx.restore();
    }
  }
  ctx.globalAlpha = 1;
}

/** CSS pixels are shared with pointer seeking. High DPI only affects rasterization. */
export function paint(
  canvas: HTMLCanvasElement,
  chart: Chart,
  at: number,
  seconds: number,
  view: View,
  settings: PreviewSettings,
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const w = canvas.clientWidth,
    h = canvas.clientHeight;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  if (!w || !h) return;
  if (
    canvas.width !== Math.round(w * dpr) ||
    canvas.height !== Math.round(h * dpr)
  ) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const { vertical, start, chartStart, chartAt, span, size, offset } = viewport(
    chart.duration,
    at,
    seconds,
    w,
    h,
    view,
    settings,
  );
  const rate = size / span;
  const pos = (time: number, origin = start) =>
    offset + (time - origin) * rate * (vertical ? -1 : 1);
  const inset = vertical ? (w - fieldWidth(w)) / 2 : 28;
  const gap = vertical ? (w - inset * 2) / 4 : (h - inset) / 4;
  const key = (i: number) => inset + (i + 0.5) * gap;
  const rect = (
    x: number,
    y: number,
    width: number,
    height: number,
    color: string,
  ) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, width, height);
  };
  ctx.font = '500 11px "Outfit Variable", sans-serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  if (vertical) {
    rect(inset, 0, 4 * gap, h, "#11152f83");
  } else {
    rect(0, 0, w, h, "#1418319c");
    rect(0, 0, w, inset, "#12193387");
  }
  for (let i = 0; i <= 4; i++) {
    const boundary = inset + gap * i;
    const tone = i % 4 === 0 ? "#e9e2ff6b" : "#e7e1fe24";
    if (vertical) rect(boundary - 0.5, 0, 1, h, tone);
    else rect(0, boundary - 0.5, w, 1, tone);
  }
  const tick = Math.max(1, Math.pow(2, Math.ceil(Math.log2(52 / rate))));
  for (
    let t = Math.ceil(start / tick) * tick;
    t <= start + span && t <= chart.duration;
    t += tick
  ) {
    const p = pos(t);
    if (vertical) {
      rect(inset, p, w - 2 * inset, 1, "#ffffff1f");
    } else {
      rect(p, inset, 1, h - inset, "#ffffff24");
      const label = time(t);
      if (p + ctx.measureText(label).width / 2 + 4 <= w) {
        ctx.fillStyle = "#dee4f7";
        ctx.fillText(label, p, 14);
      }
    }
  }
  // Keep the ruler, transport and pointer in audio time. Shift only the chart.
  const beat = 60 / chart.bpm;
  if (rate * beat > 10) {
    for (
      let t = Math.max(0, Math.ceil(chartStart / beat)) * beat;
      t < Math.min(chartStart + span, chart.duration);
      t += beat
    ) {
      if (vertical) rect(inset, pos(t, chartStart), 4 * gap, 1, "#ffffff0e");
      else rect(pos(t, chartStart), inset, 1, h - inset, "#ffffff0f");
    }
  }

  const active: (Note | undefined)[] = [];
  const visible = activeNotes(chart.notes, chartStart, chartStart + span);
  const compact = !vertical && rate < 32;
  // Faster scrolling increases separation without stretching the note heads.
  const thickness = Math.max(
    1.6,
    Math.min(
      vertical ? 12 : 8,
      (vertical ? size / FALL_SECONDS : rate) * 0.062,
    ),
  );
  const breadth = vertical
    ? gap * 0.84
    : Math.min(gap * 0.68, compact ? 29 : 62);
  ctx.save();
  ctx.beginPath();
  if (vertical) ctx.rect(inset, 0, 4 * gap, offset);
  else ctx.rect(offset - 2, inset, size + 2, 4 * gap);
  ctx.clip();
  for (let i = 0; i < visible.length; i++) {
    const note = visible[i];
    const striking =
      note.time <= chartAt && chartAt < Math.max(note.end, note.time + FLASH);
    if (striking) active[note.lane] = note;
    if (vertical && note.end < chartAt) continue;
    const center = key(note.lane);
    const chord =
      visible[i - 1]?.time === note.time || visible[i + 1]?.time === note.time;
    // Clip the occupied portion of a Hold at the judgement line, including after seeks.
    const head = vertical ? Math.max(chartAt, note.time) : note.time;
    const p = pos(head, chartStart);
    const length = note.type === "hold" ? (note.end - head) * rate : 0;
    ctx.save();
    if (vertical) {
      ctx.translate(center, p);
    } else {
      if (note.time < chartAt && !striking) ctx.globalAlpha = 0.46;
      ctx.translate(p, center);
      ctx.rotate(Math.PI / 2);
    }
    drawNote(ctx, note.type, breadth, thickness, length, chord, compact);
    ctx.restore();
  }
  ctx.restore();

  if (vertical) {
    rect(inset, offset, 4 * gap, h - offset, "#151a34ce");
    active.forEach((note, i) => {
      if (note) feedback(ctx, key(i), offset, gap, note, chartAt);
    });
    rect(inset, offset - 3, 4 * gap, 6, "#ffe6ff30");
    rect(inset, offset - 1, 4 * gap, 2, "#fff9fd");
  } else {
    rect(0, inset, offset, h - inset, "#1b213ae6");
    const x = pos(at);
    rect(x - 3, inset - 2, 6, h - inset + 2, "#fff6d31a");
    rect(x - 1, inset - 5, 2, h - inset + 5, "#fffbdd");
    ctx.fillStyle = "#fffbdd";
    ctx.beginPath();
    ctx.moveTo(x - 5, inset - 7);
    ctx.lineTo(x + 5, inset - 7);
    ctx.lineTo(x, inset);
    ctx.fill();
  }
  ctx.font = 'bold 13px "Outfit Variable", sans-serif';
  KEYS.forEach((letter, i) => {
    const x = vertical ? key(i) : offset / 2,
      y = vertical ? (h + offset) / 2 : key(i);
    const note = active[i],
      width = vertical ? 36 : 24;
    ctx.fillStyle = note ? notesByType[note.type].color : "#f4f0ff18";
    ctx.beginPath();
    ctx.roundRect(x - width / 2, y - 11, width, 22, 6);
    ctx.fill();
    ctx.fillStyle = note ? "#1c1731" : "#e0dcf5";
    ctx.fillText(letter, x, y + 0.5);
  });
}
