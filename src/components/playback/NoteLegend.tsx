import { memo, useEffect, useRef } from "react";
import type { Note } from "@/types/studio";
import {
  noteKinds,
  notesByType,
  paintLegend,
} from "@/lib/visualization/sakura";

function SymbolPreview({ kind }: { kind: Note["type"] }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (ref.current) paintLegend(ref.current, kind);
  }, [kind]);
  return <canvas ref={ref} width={96} height={40} aria-hidden="true" />;
}

export const NoteLegend = memo(function NoteLegend({
  notes,
}: {
  notes: Note[];
}) {
  const counts = { tap: 0, drag: 0, flick: 0, hold: 0 };
  for (const note of notes) counts[note.type]++;
  return (
    <ul className="note-legend" aria-label="键型与音符数">
      {noteKinds.map((kind) => (
        <li key={kind} title={notesByType[kind].label}>
          <SymbolPreview kind={kind} />
          {notesByType[kind].name} <b>{counts[kind]}</b>
        </li>
      ))}
    </ul>
  );
});
