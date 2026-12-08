import type { Arc, ArcLink } from '../../../types/arc';
import { IconAdd, IconAttach, IconBack, IconDelete, IconEdit, IconList } from '../../../components/icons';
import { ActionButton } from '../../../components/ActionButton';

interface Props {
  arcs: Arc[];
  arcLinks: ArcLink[];
  focusArc: Arc | null;
  linkMode: boolean;
  unassignedCount: number;
  pickerOpen: boolean;
  onBack: () => void;
  onOpenArc: (arcId: number) => void;
  onCreateArc: () => void;
  onToggleLinkMode: () => void;
  onEditArc: () => void;
  onDeleteArc: () => void;
  onTogglePicker: () => void;
  onShowUnassigned: () => void;
}

/** Barre sous l'en-tête : actions de la vue d'ensemble ou de l'arc ouvert, et son mini synopsis. */
export function ArcToolbar({
  arcs,
  arcLinks,
  focusArc,
  linkMode,
  unassignedCount,
  pickerOpen,
  onBack,
  onOpenArc,
  onCreateArc,
  onToggleLinkMode,
  onEditArc,
  onDeleteArc,
  onTogglePicker,
  onShowUnassigned,
}: Props) {
  if (!focusArc) {
    return (
      <section aria-label="Arcs narratifs" className="shrink-0 border-b border-amber-900/30 bg-[#221814]/95 px-3 py-2 font-sans sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-amber-200/60">
            {arcs.length === 0
              ? 'Créez un premier arc : une intrigue, un personnage, une quête…'
              : `${arcs.length} arc${arcs.length > 1 ? 's' : ''} · cliquez un arc pour voir ses chapitres`}
          </p>
          <div className="flex items-center gap-1.5">
            {unassignedCount > 0 && (
              <ActionButton
                icon={IconList}
                label={`${unassignedCount} sans arc`}
                tone="ghost"
                title="Chapitres qui ne sont dans aucun arc"
                onClick={onShowUnassigned}
              />
            )}
            {arcs.length >= 2 && (
              <ActionButton
                icon={IconAttach}
                label="Relier des arcs"
                tone={linkMode ? 'active' : 'secondary'}
                aria-pressed={linkMode}
                onClick={onToggleLinkMode}
              />
            )}
            <ActionButton icon={IconAdd} label="Nouvel arc" tone="primary" onClick={onCreateArc} />
          </div>
        </div>
      </section>
    );
  }

  const outgoing = arcLinks.filter((l) => l.fromArcId === focusArc.id);
  const incoming = arcLinks.filter((l) => l.toArcId === focusArc.id);
  const nameOf = (id: number) => arcs.find((a) => a.id === id);

  const chip = (link: ArcLink, otherId: number, arrow: string) => {
    const other = nameOf(otherId);
    if (!other) return null;
    return (
      <button
        key={`${link.id}-${arrow}`}
        type="button"
        onClick={() => onOpenArc(other.id)}
        className="inline-flex min-h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-amber-900/35 bg-neutral-900/70 px-2.5 text-[11px] text-amber-200/80 transition hover:bg-neutral-800"
        title={link.label ? `${link.label} : ${other.name}` : other.name}
      >
        <span aria-hidden="true" className="text-amber-400">{arrow}</span>
        <span className="size-2 rounded-full" style={{ backgroundColor: other.color }} aria-hidden="true" />
        {link.label ? `${link.label} · ` : ''}
        {other.name}
      </button>
    );
  };

  return (
    <section
      aria-label={`Arc ${focusArc.name}`}
      className="shrink-0 border-b border-amber-900/30 bg-[#221814]/95 px-3 py-2 font-sans sm:px-6"
      style={{ borderBottomColor: focusArc.color }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <ActionButton icon={IconBack} label="Tous les arcs" onClick={onBack} />
          <span className="size-3 shrink-0 rounded-full" style={{ backgroundColor: focusArc.color }} aria-hidden="true" />
          <h2 className="truncate font-display text-base font-bold text-amber-100">{focusArc.name}</h2>
          <span className="shrink-0 text-xs text-amber-200/50">
            {focusArc.chapterIds.length} chapitre{focusArc.chapterIds.length > 1 ? 's' : ''}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <ActionButton
            icon={IconList}
            label="Chapitres de l’arc"
            tone={pickerOpen ? 'active' : 'accent'}
            aria-pressed={pickerOpen}
            onClick={onTogglePicker}
          />
          <ActionButton icon={IconEdit} label="Modifier" tone="ghost" onClick={onEditArc} />
          <ActionButton icon={IconDelete} label="Supprimer l’arc" tone="danger" labels="never" onClick={onDeleteArc} />
        </div>
      </div>

      <p className={`mt-1.5 line-clamp-3 font-serif text-sm ${focusArc.synopsis ? 'text-amber-100/85' : 'italic text-amber-200/40'}`}>
        {focusArc.synopsis || 'Pas encore de synopsis : cliquez « Modifier » pour résumer où en est cet arc.'}
      </p>

      {(outgoing.length > 0 || incoming.length > 0) && (
        <div className="-mx-1 mt-1.5 flex items-center gap-1.5 overflow-x-auto px-1 pb-0.5" aria-label="Arcs liés">
          {incoming.map((l) => chip(l, l.fromArcId, '←'))}
          {outgoing.map((l) => chip(l, l.toArcId, '→'))}
        </div>
      )}
    </section>
  );
}