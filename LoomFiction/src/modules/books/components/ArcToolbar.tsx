import { ARC_LINK_ORDER, ARC_LINK_TYPES, type Arc, type ArcLink, type ArcLinkType } from '../../../types/arc';
import type { DraftArc, DraftLayerSettings } from '../../../types/draft';
import {
  IconAdd,
  IconAttach,
  IconBack,
  IconBook,
  IconDelete,
  IconEdit,
  IconHistory,
  IconLayers,
  IconList,
  IconNext,
  IconSync,
  type LucideIcon,
} from '../../../components/icons';
import { ActionButton } from '../../../components/ActionButton';
import { describeRelation } from '../utils/arcRelations';

const TYPE_ICON: Record<ArcLinkType, LucideIcon> = {
  then: IconNext,
  parallel: IconLayers,
  past: IconHistory,
  related: IconAttach,
};

interface Props {
  arcs: Arc[];
  arcLinks: ArcLink[];
  focusArc: Arc | null;
  focusDraftArc?: DraftArc | null;
  draftItemCount?: number;
  showSheets?: boolean;
  sheetCount?: number;
  onToggleSheets?: () => void;
  hasManualLayout?: boolean;
  onResetLayout?: () => void;
  linkMode: boolean;
  linkType: ArcLinkType;
  manualLayout: boolean;
  unassignedCount: number;
  pickerOpen: boolean;
  layers?: DraftLayerSettings;
  onToggleLayer?: (key: keyof DraftLayerSettings, value: boolean) => void;
  onBack: () => void;
  onOpenArc: (arcId: number) => void;
  onCreateArc: () => void;
  onCreateDraftArc?: () => void;
  onToggleLinkMode: () => void;
  onLinkType: (type: ArcLinkType) => void;
  onAutoLayout: () => void;
  onEditArc: () => void;
  onEditDraftArc?: () => void;
  onDeleteArc: () => void;
  onDeleteDraftArc?: () => void;
  onTogglePicker: () => void;
  onShowUnassigned: () => void;
}

export function ArcToolbar({
  arcs,
  arcLinks,
  focusArc,
  focusDraftArc = null,
  draftItemCount = 0,
  showSheets = false,
  sheetCount = 0,
  onToggleSheets,
  hasManualLayout = false,
  onResetLayout,
  linkMode,
  linkType,
  manualLayout,
  unassignedCount,
  pickerOpen,
  layers,
  onToggleLayer,
  onBack,
  onOpenArc,
  onCreateArc,
  onCreateDraftArc,
  onToggleLinkMode,
  onLinkType,
  onAutoLayout,
  onEditArc,
  onEditDraftArc,
  onDeleteArc,
  onDeleteDraftArc,
  onTogglePicker,
  onShowUnassigned,
}: Props) {
  const showOfficial = layers?.showOfficialArcs ?? true;
  const showDraft = layers?.showDraftArcs ?? true;

  if (focusDraftArc) {
    return (
      <section
        aria-label={`Brouillon d’arc ${focusDraftArc.name}`}
        className="shrink-0 border-b border-dashed border-slate-500/50 bg-slate-950/95 px-3 py-2 font-sans sm:px-6"
        style={{ borderBottomColor: focusDraftArc.color || '#94a3b8' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <ActionButton icon={IconBack} label="Tous les arcs" onClick={onBack} />
            <span
              className="size-3 shrink-0 rounded-full"
              style={{ backgroundColor: focusDraftArc.color || '#94a3b8' }}
              aria-hidden="true"
            />
            <span className="rounded border border-slate-600/60 bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-slate-300">
              Brouillon
            </span>
            <h2 className="truncate font-display text-base font-bold text-slate-100">
              {focusDraftArc.name}
            </h2>
            <span className="shrink-0 text-xs text-slate-400">
              {draftItemCount} élément{draftItemCount > 1 ? 's' : ''}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {onResetLayout && hasManualLayout && (
              <ActionButton
                icon={IconSync}
                label="Replacer"
                tone="ghost"
                title="Remettre les éléments à leur place automatique"
                onClick={onResetLayout}
              />
            )}
            {onToggleSheets && (
              <ActionButton
                icon={IconBook}
                label={`Fiches${sheetCount > 0 ? ` (${sheetCount})` : ''}`}
                tone={showSheets ? 'active' : 'secondary'}
                aria-pressed={showSheets}
                title="Afficher ou masquer le plan des fiches"
                onClick={onToggleSheets}
              />
            )}
            {onEditDraftArc && (
              <ActionButton icon={IconEdit} label="Modifier" tone="ghost" onClick={onEditDraftArc} />
            )}
            {onDeleteDraftArc && (
              <ActionButton
                icon={IconDelete}
                label="Supprimer le brouillon"
                tone="danger"
                labels="never"
                onClick={onDeleteDraftArc}
              />
            )}
          </div>
        </div>

        <p className="mt-1.5 line-clamp-2 font-serif text-sm text-slate-300/80">
          {focusDraftArc.synopsis || 'Aucun synopsis provisoire pour cet arc.'}
        </p>
      </section>
    );
  }

  if (!focusArc) {
    return (
      <section aria-label="Arcs narratifs" className="shrink-0 space-y-2 border-b border-amber-900/30 bg-[#221814]/95 px-3 py-2 font-sans sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-amber-200/60">
            {arcs.length === 0
              ? 'Créez un premier arc : une intrigue, un personnage, une quête…'
              : `${arcs.length} arc${arcs.length > 1 ? 's' : ''} · cliquez pour voir les chapitres, glissez une carte pour la placer`}
          </p>
          <div className="flex flex-wrap items-center gap-1.5">
            {onToggleLayer && (
              <div className="flex items-center gap-1" role="group" aria-label="Plans affichés">
                <button
                  type="button"
                  aria-pressed={showOfficial}
                  onClick={() => onToggleLayer('showOfficialArcs', !showOfficial)}
                  className={`min-h-8 cursor-pointer rounded-full border px-2.5 text-xs transition ${
                    showOfficial
                      ? 'border-amber-500/70 bg-amber-900/45 text-amber-100'
                      : 'border-amber-900/30 bg-neutral-900/60 text-amber-200/45'
                  }`}
                >
                  Plan officiel
                </button>
                <button
                  type="button"
                  aria-pressed={showDraft}
                  onClick={() => onToggleLayer('showDraftArcs', !showDraft)}
                  className={`min-h-8 cursor-pointer rounded-full border px-2.5 text-xs transition ${
                    showDraft
                      ? 'border-slate-400/70 bg-slate-800/80 text-slate-100'
                      : 'border-slate-700/40 bg-neutral-900/60 text-slate-400/60'
                  }`}
                >
                  Plan brouillon
                </button>
              </div>
            )}
            {unassignedCount > 0 && (
              <ActionButton
                icon={IconList}
                label={`${unassignedCount} sans arc`}
                tone="ghost"
                title="Chapitres qui ne sont dans aucun arc"
                onClick={onShowUnassigned}
              />
            )}
            {manualLayout && arcs.length > 1 && (
              <ActionButton
                icon={IconSync}
                label="Réorganiser"
                tone="ghost"
                title="Replacer les arcs automatiquement selon la chronologie"
                onClick={onAutoLayout}
              />
            )}
            <ActionButton
              icon={IconAttach}
              label="Relier au clic"
              tone={linkMode ? 'active' : 'secondary'}
              aria-pressed={linkMode}
              onClick={onToggleLinkMode}
            />
            {onCreateDraftArc && (
              <ActionButton
                icon={IconAdd}
                label="Brouillon"
                tone="secondary"
                onClick={onCreateDraftArc}
              />
            )}
            <ActionButton icon={IconAdd} label="Nouvel arc" tone="primary" onClick={onCreateArc} />
          </div>
        </div>

        <div className="-mx-1 flex items-center gap-1.5 overflow-x-auto px-1 pb-0.5" role="radiogroup" aria-label="Nature des relations à créer">
          <span className="shrink-0 text-[11px] uppercase tracking-wider text-amber-200/45">Lien</span>
          {ARC_LINK_ORDER.map((type) => {
            const Icon = TYPE_ICON[type];
            const active = type === linkType;
            return (
              <button
                key={type}
                type="button"
                role="radio"
                aria-checked={active}
                title={ARC_LINK_TYPES[type].hint}
                onClick={() => onLinkType(type)}
                className={`inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-xs transition ${
                  active
                    ? 'border-amber-500 bg-amber-900/50 text-amber-50'
                    : 'border-amber-900/35 bg-neutral-900/70 text-amber-200/70 hover:bg-neutral-800'
                }`}
              >
                <Icon className="size-3.5" aria-hidden="true" />
                {ARC_LINK_TYPES[type].label}
              </button>
            );
          })}
          <span className="hidden shrink-0 text-[11px] text-amber-200/40 md:inline">
            · glissez la poignée d’une carte vers une autre pour les relier
          </span>
        </div>
      </section>
    );
  }

  const related = arcLinks.filter((l) => l.fromArcId === focusArc.id || l.toArcId === focusArc.id);
  const nameOf = (id: number) => arcs.find((a) => a.id === id);

  const chip = (link: ArcLink, otherId: number, outgoingFromFocus: boolean) => {
    const other = nameOf(otherId);
    if (!other) return null;
    const prefix = describeRelation(link.type, outgoingFromFocus);
    return (
      <button
        key={`${link.id}-${otherId}`}
        type="button"
        onClick={() => onOpenArc(other.id)}
        className="inline-flex min-h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-amber-900/35 bg-neutral-900/70 px-2.5 text-[11px] text-amber-200/80 transition hover:bg-neutral-800"
        title={ARC_LINK_TYPES[link.type].hint}
      >
        <span className="text-amber-400/90">{prefix} :</span>
        <span className="size-2 rounded-full" style={{ backgroundColor: other.color }} aria-hidden="true" />
        {other.name}
        {link.label ? <span className="text-amber-200/45">({link.label})</span> : null}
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
          {onResetLayout && hasManualLayout && (
            <ActionButton
              icon={IconSync}
              label="Replacer"
              tone="ghost"
              title="Remettre les éléments à leur place automatique"
              onClick={onResetLayout}
            />
          )}
          {onToggleSheets && (
            <ActionButton
              icon={IconBook}
              label={`Fiches${sheetCount > 0 ? ` (${sheetCount})` : ''}`}
              tone={showSheets ? 'active' : 'secondary'}
              aria-pressed={showSheets}
              title="Afficher ou masquer le plan des fiches"
              onClick={onToggleSheets}
            />
          )}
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

      {related.length > 0 && (
        <div className="-mx-1 mt-1.5 flex items-center gap-1.5 overflow-x-auto px-1 pb-0.5" aria-label="Arcs liés">
          {related.map((l) => {
            const outgoing = l.fromArcId === focusArc.id;
            return chip(l, outgoing ? l.toArcId : l.fromArcId, outgoing);
          })}
        </div>
      )}
    </section>
  );
}