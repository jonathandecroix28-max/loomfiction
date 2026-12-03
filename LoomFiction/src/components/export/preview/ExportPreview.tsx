import type { ReactNode } from 'react';
import { labelClass, smallBtn } from '../../../utils/export/exportStyles';
import { IconFullscreen } from '../../icons';

type Props = {
  show: boolean;
  html: string;
  canAct: boolean;
  fullscreen: boolean;
  hasBook: boolean;
  bookLoading: boolean;
  hasSelection: boolean;
  controls: ReactNode;
  moreButton: ReactNode;
  onToggle: () => void;
  onFullscreen: () => void;
};

export function ExportPreview(p: Props) {
  const emptyText = p.bookLoading
    ? 'Chargement...'
    : !p.hasBook
      ? 'Choisis un roman pour prévisualiser l’export.'
      : !p.hasSelection
        ? 'Sélectionne au moins un chapitre pour générer l’aperçu.'
        : 'Rien à afficher pour le moment.';

  return (
    // Collé sous la barre de navigation (elle peut être repliée : --nav-top suit sa hauteur réelle).
    <section className="ld-sheet ld-sheet-add space-y-3 p-4 sm:p-5 lg:sticky lg:top-[calc(var(--nav-top,0px)+1rem)]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className={labelClass}>Aperçu</h2>
          <p className="mt-1 font-sans text-xs text-amber-200/50">Mise en page indicative : le rendu final dépend du format choisi.</p>
        </div>
        <div className="flex shrink-0 gap-2">
          <button
            type="button"
            onClick={p.onFullscreen}
            disabled={!p.canAct}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-amber-600 bg-amber-700 px-3 py-1.5 font-sans text-xs font-medium text-amber-50 transition hover:bg-amber-600 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <IconFullscreen className="size-3.5" aria-hidden="true" />
            Plein écran
          </button>
          <button type="button" onClick={p.onToggle} className={smallBtn} aria-expanded={p.show}>
            {p.show ? 'Masquer' : 'Afficher'}
          </button>
        </div>
      </div>

      {p.show && (
        <>
          <div className="flex items-center justify-between gap-3">
            <span className="font-sans text-xs text-amber-200/50">Texte et papier</span>
            {p.controls}
          </div>

          {!p.fullscreen &&
            (p.html ? (
              <iframe
                title="Aperçu de l’export"
                sandbox=""
                srcDoc={p.html}
                className="h-[55vh] w-full rounded-xl border border-amber-900/25 bg-white lg:h-[calc(100dvh-var(--nav-top,0px)-15rem)]"
              />
            ) : (
              <div className="rounded-xl border border-dashed border-amber-900/30 py-16 text-center font-sans text-sm text-amber-200/55">
                {emptyText}
              </div>
            ))}
          {!p.fullscreen && p.moreButton}
        </>
      )}
    </section>
  );
}