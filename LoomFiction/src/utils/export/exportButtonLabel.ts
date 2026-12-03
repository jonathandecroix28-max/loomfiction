export type ExportProgress = { done: number; total: number } | null;

export function exportButtonLabel(busy: boolean, progress: ExportProgress, formatLabel?: string) {
  if (!busy) return `Exporter en ${formatLabel}`;
  return progress && progress.total > 1 ? `Préparation… ${progress.done}/${progress.total}` : 'Préparation…';
}