import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useOverlayLock } from '../../../hooks/export/useOverlayLock';
import { IconClose } from '../../icons';

type Props = { title?: string; html: string; controls: ReactNode; footer: ReactNode; onClose: () => void };

export function FullscreenPreview({ title, html, controls, footer, onClose }: Props) {
  useOverlayLock(true, onClose);
  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Aperçu en plein écran"
      className="fixed inset-0 z-80 flex flex-col bg-[var(--c-page)] font-serif text-[var(--c-ink)]"
    >
      <div className="flex items-center justify-between gap-2 border-b border-amber-900/40 bg-neutral-950 px-3 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))]">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-amber-700 px-3 py-2 font-sans text-sm font-medium text-amber-50 transition hover:bg-amber-600"
        >
          <IconClose className="size-4" aria-hidden="true" />
          Fermer
        </button>
        <span className="hidden min-w-0 truncate text-sm text-amber-200/60 sm:block">{title}</span>
        {controls}
      </div>

      {html ? (
        <iframe title="Aperçu de l’export en plein écran" sandbox="" srcDoc={html} className="min-h-0 w-full flex-1 border-0 bg-white" />
      ) : (
        <div className="flex flex-1 items-center justify-center px-6 text-center font-sans text-sm text-amber-200/55">
          Sélectionne au moins un chapitre pour générer l’aperçu.
        </div>
      )}

      {footer && (
        <div className="border-t border-amber-900/40 bg-neutral-950 px-3 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2">
          {footer}
        </div>
      )}
    </div>,
    document.body,
  );
}