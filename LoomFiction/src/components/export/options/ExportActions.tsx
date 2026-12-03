import type { Status } from '../../../hooks/export/useExportActions';
import { StatusBanner } from '../StatusBanner';
import { IconCopy } from '../../icons';
import { primaryBtn, secondaryBtn } from '../../../utils/export/exportStyles';

type Props = {
  status: Status;
  busy: boolean;
  copying: boolean;
  progress: { done: number; total: number } | null;
  canAct: boolean;
  formatLabel?: string;
  showSelectHint: boolean;
  onExport: () => void;
  onCopy: () => void;
};

/** Libellé du bouton d'export, partagé avec la barre fixe des petits écrans. */
export function exportButtonLabel(busy: boolean, progress: Props['progress'], formatLabel?: string) {
  if (!busy) return `Exporter en ${formatLabel}`;
  return progress && progress.total > 1 ? `Préparation… ${progress.done}/${progress.total}` : 'Préparation…';
}

export function ExportActions({
  status,
  busy,
  copying,
  progress,
  canAct,
  formatLabel,
  showSelectHint,
  onExport,
  onCopy,
}: Props) {
  const disabled = busy || copying || !canAct;
  const showProgress = busy && !!progress && progress.total > 1;

  return (
    <div className="space-y-3">
      {/* Sur les petits écrans, le message est affiché dans la barre fixe du bas de page. */}
      <div className="hidden lg:block">
        <StatusBanner status={status} />
      </div>

      {/* Sur les petits écrans, le bouton d'export est dans la barre fixe du bas de page. */}
      <button type="button" onClick={onExport} disabled={disabled} className={`${primaryBtn} hidden w-full py-3.5 lg:flex`}>
        {exportButtonLabel(busy, progress, formatLabel)}
      </button>

      {showProgress && progress && (
        <div
          className="h-1.5 overflow-hidden rounded-full bg-neutral-900"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={progress.total}
          aria-valuenow={progress.done}
          aria-label="Préparation de l’export"
        >
          <div className="h-full rounded-full bg-amber-600 transition-[width] duration-300" style={{ width: `${(progress.done / progress.total) * 100}%` }} />
        </div>
      )}

      <button type="button" onClick={onCopy} disabled={disabled} className={`${secondaryBtn} w-full`}>
        {copying ? (
          'Copie…'
        ) : (
          <>
            <IconCopy className="size-4" aria-hidden="true" />
            Copier le texte (pour le coller ailleurs)
          </>
        )}
      </button>

      {showSelectHint && <p className="text-center font-sans text-xs text-amber-200/55">Sélectionne au moins un chapitre.</p>}
    </div>
  );
}