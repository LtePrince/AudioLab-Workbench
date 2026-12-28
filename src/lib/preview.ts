export const FALL_SPEED = { min: 0.5, max: 4, step: 0.1 };
export const CHART_DELAY = { min: -1000, max: 1000, step: 1 };

export interface PreviewSettings {
  fallSpeed: number;
  delayMs: number;
}

export const DEFAULT_PREVIEW: PreviewSettings = { fallSpeed: 1.5, delayMs: 0 };

export function previewSettings(value: unknown): PreviewSettings {
  const { fallSpeed, delayMs } = (value ?? {}) as Partial<PreviewSettings>;
  return {
    fallSpeed:
      typeof fallSpeed === "number" &&
      fallSpeed >= FALL_SPEED.min &&
      fallSpeed <= FALL_SPEED.max
        ? Math.round(fallSpeed * 10) / 10
        : DEFAULT_PREVIEW.fallSpeed,
    delayMs:
      typeof delayMs === "number" &&
      delayMs >= CHART_DELAY.min &&
      delayMs <= CHART_DELAY.max
        ? Math.round(delayMs)
        : DEFAULT_PREVIEW.delayMs,
  };
}
