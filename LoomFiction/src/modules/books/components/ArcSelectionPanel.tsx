import { useState } from 'react';
import type { ChapterResponse } from '../../../types/chapter';
import { ARC_LINK_ORDER, ARC_LINK_TYPES, type Arc, type ArcLink, type ArcLinkType, type GraphSelection } from '../../../types/arc';
import { IconBook, IconClose, IconDelete, IconEdit, IconSave, IconCompare } from '../../../components/icons';
import { ActionButton } from '../../../components/ActionButton';

interface Props {
  selection: GraphSelection;
  arcs: Arc[];
  arcLinks: ArcLink[];
  chapters: ChapterResponse[];
  /** Arc ouvert, pour proposer « Retirer de l'arc » sur un chapitre. */
  focusArc: Arc | null;
  onClose: () => void;
  onRead: (chapterId: number) => void;
  onEditChapter: (chapterId: number) => void;
  onRemoveFromArc: (chapterId: number) => void;
  onSaveLabel: (linkId: number, label: string) => void;
  onSwapLink: (linkId: number) => void;
  onChangeType: (linkId: number, type: ArcLinkType) => void;
  onDeleteLink: (linkId: number) => void;
}

const PANEL =
  'absolute inset-x-2 bottom-2 z-10 rounded-2xl border border-amber-700/40 bg-neutral-950/95 p-3 font-sans shadow-2xl backdrop-blur-md sm:inset-x-auto sm:bottom-4 sm:left-4 sm:w-96';

/** Détail d'une relation entre arcs ou d'un chapitre : fenêtre flottante en bas. */
export function ArcSelectionPanel(props: Props) {
  const { selection, onClose } = props;

  return (
    <aside aria-label="Détail de la sélection" className={PANEL}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-amber-300/60">
          {selection.type === 'arcLink' ? 'Relation entre arcs' : 'Chapitre'}
        </p>
        <ActionButton icon={IconClose} label="Fermer le détail" tone="ghost" labels="never" onClick={onClose} />
      </div>
      {selection.type === 'arcLink' ? <LinkDetail {...props} linkId={selection.id} /> : <ChapterDetail {...props} chapterId={selection.id} />}
    </aside>
  );
}

function LinkDetail({
  linkId,
  arcs,
  arcLinks,
  onSaveLabel,
  onSwapLink,
  onChangeType,
  onDeleteLink,
}: Props & { linkId: number }) {
  const link = arcLinks.find((l) => l.id === linkId);
  const from = arcs.find((a) => a.id === link?.fromArcId);
  const to = arcs.find((a) => a.id === link?.toArcId);
  // Le champ est recréé quand on change de relation (key) : pas de synchronisation d'état à gérer.
  if (!link || !from || !to) return null;
  return <LinkForm key={`${link.id}-${link.label}`} link={link} from={from} to={to} onSaveLabel={onSaveLabel} onSwapLink={onSwapLink} onChangeType={onChangeType} onDeleteLink={onDeleteLink} />;
}

function LinkForm({
  link,
  from,
  to,
  onSaveLabel,
  onSwapLink,
  onChangeType,
  onDeleteLink,
}: {
  link: ArcLink;
  from: Arc;
  to: Arc;
  onSaveLabel: (linkId: number, label: string) => void;
  onSwapLink: (linkId: number) => void;
  onChangeType: (linkId: number, type: ArcLinkType) => void;
  onDeleteLink: (linkId: number) => void;
}) {
  const [label, setLabel] = useState(link.label);
  const meta = ARC_LINK_TYPES[link.type];
  // Une seule voie d’enregistrement (Entrée, perte de focus ou bouton) : pas de double écriture.
  const commit = () => {
    if (label.trim() !== link.label) onSaveLabel(link.id, label);
  };

  return (
    <div className="space-y-3">
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-serif text-sm text-amber-100">
        <span className="inline-flex items-center gap-1.5 font-semibold">
          <span className="size-2.5 rounded-full" style={{ backgroundColor: from.color }} aria-hidden="true" />
          {from.name}
        </span>
        <span className="text-amber-400" aria-hidden="true">
          {link.type === 'then' ? '→' : link.type === 'past' ? '↶' : link.type === 'parallel' ? '＝' : '∼'}
        </span>
        <span className="inline-flex items-center gap-1.5 font-semibold">
          <span className="size-2.5 rounded-full" style={{ backgroundColor: to.color }} aria-hidden="true" />
          {to.name}
        </span>
      </p>

      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Nature de la relation">
        {ARC_LINK_ORDER.map((type) => (
          <button
            key={type}
            type="button"
            role="radio"
            aria-checked={link.type === type}
            title={ARC_LINK_TYPES[type].hint}
            onClick={() => onChangeType(link.id, type)}
            className={`min-h-9 cursor-pointer rounded-full border px-3 text-xs transition ${
              link.type === type
                ? 'border-amber-500 bg-amber-900/50 text-amber-50'
                : 'border-amber-900/35 bg-neutral-900/70 text-amber-200/70 hover:bg-neutral-800'
            }`}
          >
            {ARC_LINK_TYPES[type].label}
          </button>
        ))}
      </div>
      <p className="text-[11px] text-amber-200/50">{meta.hint}</p>

      <div className="flex gap-2">
        <input
          type="text"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commit();
            }
          }}
          placeholder="Nom (facultatif) : déclenche, croise, résout…"
          aria-label="Nom de la relation"
          maxLength={40}
          className="min-w-0 flex-1 rounded-xl border border-amber-900/40 bg-neutral-900 px-3 py-2 font-serif text-base text-amber-100 placeholder:text-amber-200/35 focus:border-amber-500 focus:outline-none sm:text-xs"
        />
        <ActionButton icon={IconSave} label="Enregistrer" tone="accent" onClick={commit} />
      </div>

      <div className="flex flex-wrap gap-1.5">
        {meta.directional && (
          <ActionButton icon={IconCompare} label="Inverser le sens" labels="always" onClick={() => onSwapLink(link.id)} />
        )}
        <ActionButton icon={IconDelete} label="Supprimer la relation" tone="danger" labels="always" onClick={() => onDeleteLink(link.id)} />
      </div>
    </div>
  );
}

function ChapterDetail({
  chapterId,
  chapters,
  arcs,
  focusArc,
  onRead,
  onEditChapter,
  onRemoveFromArc,
}: Props & { chapterId: number }) {
  const chapter = chapters.find((c) => c.id === chapterId);
  if (!chapter) return null;
  const inArcs = arcs.filter((a) => a.chapterIds.includes(chapter.id));

  return (
    <div className="space-y-3">
      <p className="font-display text-lg font-bold text-amber-100">
        {chapter.chapter_number}. {chapter.title}
      </p>
      <div className="flex flex-wrap gap-1.5">
        <ActionButton icon={IconBook} label="Lire" labels="always" onClick={() => onRead(chapter.id)} />
        <ActionButton icon={IconEdit} label="Éditer" tone="primary" labels="always" onClick={() => onEditChapter(chapter.id)} />
        {focusArc && (
          <ActionButton icon={IconDelete} label="Retirer de l’arc" tone="danger" labels="always" onClick={() => onRemoveFromArc(chapter.id)} />
        )}
      </div>
      <p className="flex flex-wrap items-center gap-1.5 text-xs text-amber-200/60">
        Arcs :
        {inArcs.length === 0 && <span className="italic">aucun</span>}
        {inArcs.map((a) => (
          <span key={a.id} className="inline-flex items-center gap-1 rounded-full border border-amber-900/35 bg-neutral-900/70 px-2 py-0.5">
            <span className="size-2 rounded-full" style={{ backgroundColor: a.color }} aria-hidden="true" />
            {a.name}
          </span>
        ))}
      </p>
    </div>
  );
}