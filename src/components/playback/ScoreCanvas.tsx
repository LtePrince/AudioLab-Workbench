import { useEffect, useRef } from "react";
import { usePreviewSettings } from "@/hooks/usePreviewSettings";
import type { Chart } from "@/types/studio";
import {
  paint,
  seek,
  viewport,
  type View,
  type Viewport,
} from "@/lib/visualization/score";

export interface Timeline {
  view: View;
  seconds: number;
  cursor: number;
  seekTo: (seconds: number) => void;
}

export function ScoreCanvas({
  chart,
  label = "四轨谱面",
  timeline: { view, seconds, cursor, seekTo },
}: {
  chart: Chart;
  label?: string;
  timeline: Timeline;
}) {
  const { settings } = usePreviewSettings();
  const pad = useRef<HTMLCanvasElement>(null);
  const drag = useRef<Viewport | null>(null);
  const duration = chart.duration;
  const point = useRef(0);
  useEffect(() => {
    const el = pad.current;
    if (!el) return;
    const resize = new ResizeObserver(() =>
      paint(el, chart, point.current, seconds, view, settings),
    );
    resize.observe(el);
    return () => resize.disconnect();
  }, [chart, seconds, view, settings]);
  useEffect(() => {
    point.current = cursor;
    if (pad.current) paint(pad.current, chart, cursor, seconds, view, settings);
  }, [chart, cursor, seconds, view, settings]);

  const scrub = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drag.current) return;
    const rect = event.currentTarget.getBoundingClientRect();
    seekTo(
      seek(
        drag.current,
        event.clientX - rect.left,
        event.clientY - rect.top,
        duration,
      ),
    );
  };
  return (
    <div className="roll" data-direction={view}>
      <canvas
        ref={pad}
        role="img"
        aria-label={
          label + "，共 " + chart.notes.length + " 个音符，可拖动定位播放位置"
        }
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          const el = event.currentTarget;
          drag.current = viewport(
            duration,
            cursor,
            seconds,
            el.clientWidth,
            el.clientHeight,
            view,
            settings,
          );
          el.setPointerCapture(event.pointerId);
          scrub(event);
        }}
        onPointerMove={scrub}
        onPointerUp={() => {
          drag.current = null;
        }}
        onLostPointerCapture={() => {
          drag.current = null;
        }}
      />
      {chart.notes.length === 0 && (
        <span className="no-notes">该曲没有检测到起点</span>
      )}
    </div>
  );
}
