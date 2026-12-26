/**
 * Format a reading progress value (0.0 ~ 1.0) as a display label such as
 * "[87.9%]". Display only: never mix this into a real file path.
 * Out-of-range and non-finite values are clamped so short/empty files
 * (progress 0) render as "[0.0%]" instead of breaking the header.
 */
export function formatProgressLabel(progress: number): string {
  const clamped = Number.isFinite(progress)
    ? Math.min(1, Math.max(0, progress))
    : 0;
  return `[${(clamped * 100).toFixed(1)}%]`;
}
