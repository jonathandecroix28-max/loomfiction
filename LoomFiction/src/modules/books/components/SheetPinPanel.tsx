import DOMPurify from 'dompurify';
import type { CategoryResponse } from '../../../types/category';
import type { IdeaResponse } from '../../../types/idea';
import type { SheetResponse } from '../../../types/sheet';
import { IconBook, IconClose, IconDelete, IconLayers } from '../../../components/icons';
import { ActionButton } from '../../../components/ActionButton';

interface Props {
  sheet: SheetResponse;
  category: CategoryResponse | null;
  arcName: string;
  /** Toutes les duites de la fiche, dans l’ordre de la fiche. */
  cards: IdeaResponse[];
  /** La fiche est dépliée sur le graphe. */
  expanded: boolean;
  onToggleExpanded: () => void;
  onOpen: () => void;
  onRemove: () => void;
  onClose: () => void;
}

const PANEL =
  'absolute inset-x-2 bottom-2 z-10 flex max-h-[70dvh] flex-col rounded-2xl border border-amber-700/40 bg-neutral-950/95 p-3 font-sans shadow-2xl backdrop-blur-md sm:inset-x-auto sm:bottom-4 sm:left-4 sm:max-h-[78dvh] sm:w-[28rem]';

const clean = (html: string) =>
  DOMPurify.sanitize(html, {
    USE_PROFILES: { html: true },
    ADD_ATTR: ['data-type', 'data-id', 'data-label'],
  });

/** Fiche complète (toutes les duites, mise en forme conservée), avec déplier/réduire sur le graphe. */
export function SheetPinPanel({
  sheet,
  category,
  arcName,
  cards,
  expanded,
  onToggleExpanded,
  onOpen,
  onRemove,
  onClose,
}: Props) {
  const filled = cards.filter((c) => c.description?.trim());

  return (
    <aside aria-label="Détail de la fiche" className={PANEL}>
      <div className="mb-2 flex shrink-0 items-center justify-between gap-2">
        <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-amber-300/60">Fiche</p>
        <ActionButton icon={IconClose} label="Fermer le détail" tone="ghost" labels="never" onClick={onClose} />
      </div>

      <div className="shrink-0 space-y-2">
        <p className="font-display text-lg font-bold text-amber-100">{sheet.name}</p>
        <div className="flex flex-wrap items-center gap-2">
          {category && (
            <span
              className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs"
              style={{ borderColor: category.color, color: category.color }}
            >
              Fil · {category.name}
            </span>
          )}
          <span className="text-xs text-amber-200/60">
            {cards.length} duite{cards.length > 1 ? 's' : ''} · placée sur « {arcName} »
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <ActionButton
            icon={IconLayers}
            label={expanded ? 'Réduire sur le graphe' : 'Déplier sur le graphe'}
            tone={expanded ? 'active' : 'secondary'}
            labels="always"
            aria-pressed={expanded}
            onClick={onToggleExpanded}
          />
          <ActionButton icon={IconBook} label="Ouvrir la fiche" tone="primary" labels="always" onClick={onOpen} />
          <ActionButton icon={IconDelete} label="Retirer du plan" tone="danger" labels="always" onClick={onRemove} />
        </div>
      </div>

      <div className="mt-3 min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain pr-1">
        {filled.length === 0 ? (
          <p className="text-xs italic text-amber-200/50">Aucune duite tissée sur cette fiche pour l’instant.</p>
        ) : (
          filled.map((card) => (
            <section key={card.id} className="rounded-xl border border-amber-900/25 bg-neutral-900/70 p-3">
              <h3 className="font-serif text-sm font-bold text-amber-200">{card.name}</h3>
              <div
                className="mt-1.5 break-words font-serif text-[13px] leading-6 text-amber-200/80 [&_a]:text-amber-300 [&_a]:underline [&_em]:italic [&_ol]:my-1 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:mb-1.5 [&_p:last-child]:mb-0 [&_strong]:font-bold [&_ul]:my-1 [&_ul]:list-disc [&_ul]:pl-5"
                dangerouslySetInnerHTML={{ __html: clean(card.description ?? '') }}
              />
            </section>
          ))
        )}
      </div>
    </aside>
  );
}