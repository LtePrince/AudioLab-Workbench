import { useId } from "react";
import { ChevronDown, Minus, Plus, RotateCcw, Settings2 } from "lucide-react";
import { usePreviewSettings } from "@/hooks/usePreviewSettings";
import { FALL_SPEED, CHART_DELAY, DEFAULT_PREVIEW } from "@/lib/preview";

function delayLabel(value: number) {
  return (value > 0 ? "+" : "") + value + " ms";
}

function Adjustment({
  label,
  value,
  display,
  range,
  onChange,
}: {
  label: string;
  value: number;
  display: string;
  range: typeof FALL_SPEED;
  onChange: (value: number) => void;
}) {
  const id = useId();
  const { min, max, step } = range;
  return (
    <div>
      <div className="field-line">
        <label htmlFor={id}>{label}</label>
        <output htmlFor={id}>{display}</output>
      </div>
      <div className="preview-adjustment">
        <button
          type="button"
          aria-label={"减小" + label}
          disabled={value <= min}
          onClick={() => onChange(value - step)}
        >
          <Minus size={14} />
        </button>
        <input
          id={id}
          className="slider"
          type="range"
          aria-label={label}
          aria-valuetext={display}
          {...range}
          value={value}
          onChange={(event) => onChange(event.currentTarget.valueAsNumber)}
          style={{
            backgroundSize: ((value - min) / (max - min)) * 100 + "% 100%",
          }}
        />
        <button
          type="button"
          aria-label={"增大" + label}
          disabled={value >= max}
          onClick={() => onChange(value + step)}
        >
          <Plus size={14} />
        </button>
      </div>
    </div>
  );
}

export function PreviewControls() {
  const { settings, update } = usePreviewSettings();
  return (
    <div className="preview-controls" role="group" aria-label="预览设置">
      <div className="preview-adjustments">
        <Adjustment
          label="下落速度"
          value={settings.fallSpeed}
          display={settings.fallSpeed.toFixed(1) + "×"}
          range={FALL_SPEED}
          onChange={(fallSpeed) => update({ ...settings, fallSpeed })}
        />
        <Adjustment
          label="谱面延时"
          value={settings.delayMs}
          display={delayLabel(settings.delayMs)}
          range={CHART_DELAY}
          onChange={(delayMs) => update({ ...settings, delayMs })}
        />
      </div>
      <div className="field-line">
        <small>仅预览 · 正值延后，负值提前</small>
        <button
          className="text-action"
          type="button"
          onClick={() => update(DEFAULT_PREVIEW)}
        >
          <RotateCcw size={13} />
          恢复默认
        </button>
      </div>
    </div>
  );
}

export function PreviewSettings() {
  const { settings } = usePreviewSettings();
  return (
    <details className="preview-preferences">
      <summary>
        <Settings2 size={16} />
        预览设置
        <span>
          {settings.fallSpeed.toFixed(1)}× · {delayLabel(settings.delayMs)}
        </span>
        <ChevronDown size={15} />
      </summary>
      <PreviewControls />
    </details>
  );
}
