import type { Note } from "@/types/studio";

type Kind = Note["type"];
type Context = CanvasRenderingContext2D;

// The same colors drive both score directions, the legend and key feedback.
export const notesByType = {
  tap: { name: "Tap", label: "单击", color: "#ff91cf", shade: "#e448a5" },
  drag: { name: "Drag", label: "拖动", color: "#73d4ff", shade: "#4281ff" },
  flick: { name: "Flick", label: "滑动", color: "#ff546e", shade: "#ed174b" },
  hold: { name: "Hold", label: "长按", color: "#c79aff", shade: "#ad62f6" },
} as const;
export const noteKinds = Object.keys(notesByType) as Kind[];

// Build each head once at high resolution. The lane never enters the artwork.
const heads = new Map<string, HTMLCanvasElement>();
function sprite(kind: Kind, chord: boolean) {
  const token = kind + (chord ? "-chord" : "");
  const ready = heads.get(token);
  if (ready) return ready;
  const src = document.createElement("canvas");
  src.width = 480;
  src.height = 128;
  const g = src.getContext("2d")!;
  g.setTransform(4, 0, 0, 4, 240, 64);
  g.lineJoin = "round";
  const { color, shade } = notesByType[kind];
  function shape(
    path: Path2D,
    fill: string | CanvasGradient,
    stroke = "#fff9ff",
    line = 1.05,
  ) {
    g.strokeStyle = stroke;
    g.lineWidth = line;
    g.fillStyle = fill;
    g.fill(path);
    g.stroke(path);
  }
  const gradient = g.createLinearGradient(0, -4, 0, 4);
  gradient.addColorStop(0, "#fffaff");
  gradient.addColorStop(0.3, color);
  gradient.addColorStop(1, shade);
  const width = { tap: 40, drag: 31, flick: 46, hold: 49 }[kind];
  const h = kind === "drag" ? 3.1 : 4.2;
  const bar = new Path2D();
  bar.moveTo(-width, 0);
  bar.lineTo(-width + 6, -h);
  bar.lineTo(width - 6, -h);
  bar.lineTo(width, 0);
  bar.lineTo(width - 6, h);
  bar.lineTo(-width + 6, h);
  bar.closePath();
  if (chord) {
    g.shadowColor = "#fff3fc";
    g.shadowBlur = 21;
    shape(bar, "#fff");
    g.shadowBlur = 0;
  }
  shape(bar, gradient);
  for (const side of [-1, 1]) {
    g.save();
    g.scale(side, 1);
    if (kind === "tap") {
      shape(new Path2D("M39 0 Q45 -9 52 -4 L50 -2 L54 0 Q49 6 39 0 Z"), color);
      shape(new Path2D("M40 1 Q45 1 49 5 Q42 7 40 1 Z"), shade, "#ffe4fd", 0.8);
    } else if (kind === "drag") {
      shape(new Path2D("M41 0 L47 -3.5 L53 0 L47 3.5 Z"), gradient);
      shape(
        new Path2D("M35 0 L37 -1.7 L39 0 L37 1.7 Z"),
        "#dcf9ff",
        "#d9f7ff",
        0.5,
      );
    } else if (kind === "flick") {
      shape(new Path2D("M36 -4 L45 -4 L50 0 L45 4 L36 4 L41 0 Z"), "#ff90ac");
    }
    g.restore();
  }
  if (kind === "flick") {
    const petal = new Path2D("M0 0 Q-6 -6 -2.8 -11 L0 -9 L2.8 -11 Q6 -6 0 0Z");
    for (let i = 0; i < 5; i++) {
      shape(petal, "#db2158", "#fff5ff", 1.3);
      g.rotate((2 * Math.PI) / 5);
    }
    g.beginPath();
    g.arc(0, 0, 2.5, 0, 2 * Math.PI);
    g.fillStyle = "#fffcec";
    g.fill();
  }
  heads.set(token, src);
  return src;
}

// Work in local coordinates: the note head is at (0,0), the future is up.
// Rotation maps this to the horizontal roll without altering any event time.
export function drawNote(
  ctx: Context,
  kind: Kind,
  breadth: number,
  thickness: number,
  length: number,
  chord: boolean,
  compact: boolean,
) {
  const { color } = notesByType[kind];
  if (compact) {
    if (length) {
      ctx.fillStyle = color + "a8";
      ctx.fillRect(-breadth * 0.35, -length, breadth * 0.7, length);
    }
    ctx.fillStyle = color;
    ctx.fillRect(-breadth * 0.45, -thickness / 2, breadth * 0.9, thickness);
    return;
  }
  if (kind === "hold" && length > 0) {
    const width = breadth * 0.8;
    const fill = ctx.createLinearGradient(0, 0, 0, -length);
    fill.addColorStop(0, "#f464c3de");
    fill.addColorStop(0.6, "#c687ffac");
    fill.addColorStop(1, "#b5a3ff62");
    ctx.fillStyle = fill;
    ctx.fillRect(-width / 2, -length, width, length);
    ctx.fillStyle = "#fff0ffbf";
    const rail = chord ? 2.2 : 1.3;
    for (const x of [-width / 2, width / 2 - rail])
      ctx.fillRect(x, -length, rail, length);
    ctx.fillStyle = "#ffe9ffc4";
    ctx.fillRect(-width * 0.044, -length, width * 0.088, length);
    ctx.fillStyle = "#fff0ff";
    ctx.fillRect(-width / 2, -length, width, 1.8);
  }
  const height = thickness * 3.6;
  ctx.drawImage(
    sprite(kind, chord),
    -breadth / 2,
    -height / 2,
    breadth,
    height,
  );
}

export function paintLegend(canvas: HTMLCanvasElement, kind: Kind) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(2, 0, 0, 2, 48, kind === "hold" ? 29 : 20);
  ctx.clearRect(-24, -17, 48, 34);
  drawNote(ctx, kind, 44, 5.25, kind === "hold" ? 10 : 0, false, false);
}
