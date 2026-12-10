import { useMemo, useState } from 'react';
import type { KeyboardEvent } from 'react';
import type { ChapterResponse } from '../../../types/chapter';
import type { Arc, GraphSelection } from '../../../types/arc';
import type { DraftArc, DraftChapter, DraftChapterKind, DraftLayerSettings } from '../../../types/draft';
import { GraphCanvas, type Box } from '../../../components/graph/GraphCanvas';
import { wrapText } from '../utils/svgText';
import { KIND_HINT, KIND_LABEL, KIND_ORDER, KIND_SHORT } from '../utils/draftKinds';

interface Props {
  arc: Arc | DraftArc;
  isDraftArc?: boolean;
  chapters: ChapterResponse[];
  allArcs: Arc[];
  draftChapters?: DraftChapter[];
  layers?: DraftLayerSettings;
  vertical: boolean;
  selection: GraphSelection | null;
  selectedDraftItemId?: number | null;
  onChapterClick: (chapterId: number) => void;
  onDraftChapterClick?: (draftChapterId: number) => void;
  onAddClick: () => void;
  /** Reçoit le type choisi dans le menu « + Ajouter ». */
  onAddDraftItemClick?: (kind: DraftChapterKind) => void;
  onBackgroundClick: () => void;
}

const R = 28;
const STEP_H = 150;
const STEP_V = 112;
const MAX_DOTS = 5;
const DRAFT_W = 142;
const DRAFT_H = 64;
const MENU_ROW = 32;

export function ArcChapterGraph({
  arc,
  isDraftArc = false,
  chapters,
  allArcs,
  draftChapters = [],
  layers,
  vertical,
  selection,
  selectedDraftItemId = null,
  onChapterClick,
  onDraftChapterClick,
  onAddClick,
  onAddDraftItemClick,
  onBackgroundClick,
}: Props) {
  const [menuOpen, setMenuOpen] = useState(false);

  const showOfficialChapters = !isDraftArc && (layers?.showOfficialChapters ?? true);
  const showDraftChapters = layers?.showDraftChapters ?? true;
  const showFreeIdeas = layers?.showFreeIdeas ?? true;
  // Pas de bouton d’ajout si le calque masque les éléments : on créerait quelque chose d’invisible.
  const canAddDraft = Boolean(onAddDraftItemClick) && showDraftChapters;

  const officialArcIds = useMemo(() => {
    if (isDraftArc) return [];
    return 'chapterIds' in arc && Array.isArray(arc.chapterIds) ? arc.chapterIds : [];
  }, [arc, isDraftArc]);

  const visibleChapters = useMemo(
    () => (showOfficialChapters ? chapters : []),
    [chapters, showOfficialChapters],
  );

  // Correction : une idée rattachée à un autre arc n’apparaît plus dans tous les arcs.
  // - élément rattaché à CET arc  -> calque « chapitres & scènes brouillons »
  // - idée libre (sans arc)       -> calque « idées libres »
  const visibleDraftItems = useMemo(
    () =>
      draftChapters.filter((item) => {
        const free = item.arcId == null || !item.arcType;
        if (free) return item.kind === 'idea' && showFreeIdeas;
        const sameType = isDraftArc ? 'draft' : 'official';
        return item.arcType === sameType && item.arcId === arc.id && showDraftChapters;
      }),
    [draftChapters, arc.id, isDraftArc, showDraftChapters, showFreeIdeas],
  );

  const showDraftPlane =
    isDraftArc || visibleDraftItems.length > 0 || (canAddDraft && showDraftChapters);
  const draftSlots = visibleDraftItems.length + (canAddDraft && showDraftPlane ? 1 : 0);

  const total = visibleChapters.length + 1;
  const step = vertical ? STEP_V : STEP_H;

  const base = useMemo<Box>(() => {
    const length = Math.max(0, (total - 1) * step);
    const draftLength = draftSlots * (vertical ? 96 : 168) + (canAddDraft ? 110 : 0);
    const draftShift = showDraftPlane ? (vertical ? 210 : 160) : 0;
    return vertical
      ? { x: -90, y: -90, w: 420 + draftShift, h: Math.min(Math.max(length, draftLength) + 220, 460 * 2.2) }
      : { x: -100, y: -110, w: Math.min(Math.max(length, draftLength) + 240, 280 * 3.4), h: 290 + draftShift };
  }, [total, step, vertical, draftSlots, canAddDraft, showDraftPlane]);

  const at = (index: number) => (vertical ? { x: 0, y: index * step } : { x: index * step, y: 0 });
  // Un arc brouillon n’a pas de chapitres officiels : on ignore donc ses ids pour la comparaison.
  const sharedArcs = (chapterId: number) =>
    allArcs.filter((a) => (isDraftArc || a.id !== arc.id) && a.chapterIds.includes(chapterId));

  const onKey = (event: KeyboardEvent, action: () => void) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      action();
    }
  };

  const draftPlaneOffset = isDraftArc
    ? { x: 0, y: 0 }
    : vertical
      ? { x: 210, y: 0 }
      : { x: 0, y: 155 };

  const addDraftPos = vertical
    ? { x: draftPlaneOffset.x, y: visibleDraftItems.length * 92 }
    : { x: visibleDraftItems.length * 165, y: draftPlaneOffset.y };

  const arcColor = arc.color || '#94a3b8';

  return (
    <GraphCanvas
      key={`arc-${isDraftArc ? 'draft' : 'official'}-${arc.id}-${vertical ? 'v' : 'h'}-${total}-${visibleDraftItems.length}`}
      base={base}
      ariaLabel={`Chapitres de l’arc ${arc.name}`}
      onBackgroundClick={() => {
        setMenuOpen(false);
        onBackgroundClick();
      }}
    >
      {({ wasDrag }) => (
        <>
          <defs>
            <marker id="chapter-arrow" viewBox="0 0 14 14" refX={12} refY={7} markerWidth={14} markerHeight={14} markerUnits="userSpaceOnUse" orient="auto">
              <path d="M1 1L13 7L1 13z" fill={arcColor} />
            </marker>
          </defs>

          {visibleChapters.map((chapter, index) => {
            if (index === visibleChapters.length - 1) return null;
            const a = at(index);
            const b = at(index + 1);
            const gap = R + 6;
            const [x1, y1, x2, y2] = vertical
              ? [a.x, a.y + gap, b.x, b.y - gap - 4]
              : [a.x + gap, a.y, b.x - gap - 4, b.y];
            return (
              <line key={`edge-${chapter.id}`} x1={x1} y1={y1} x2={x2} y2={y2} stroke={arcColor} strokeWidth={3} strokeLinecap="round" markerEnd="url(#chapter-arrow)" opacity={0.85} />
            );
          })}

          {visibleChapters.map((chapter, index) => {
            const p = at(index);
            const selected = selection?.type === 'chapter' && selection.id === chapter.id;
            const lines = wrapText(chapter.title, vertical ? 24 : 16, 2);
            const others = sharedArcs(chapter.id);

            return (
              <g
                key={chapter.id}
                transform={`translate(${p.x} ${p.y})`}
                role="button"
                tabIndex={0}
                aria-label={`Chapitre ${chapter.chapter_number} : ${chapter.title}`}
                aria-pressed={selected}
                className="cursor-pointer outline-none"
                onClick={() => {
                  if (!wasDrag()) onChapterClick(chapter.id);
                }}
                onKeyDown={(event) => onKey(event, () => onChapterClick(chapter.id))}
              >
                <title>{chapter.title}</title>
                {selected && <circle r={R + 8} fill="none" style={{ stroke: 'var(--g-ring)' }} strokeWidth={2} />}
                <circle r={R} style={{ fill: selected ? 'var(--g-node-selected)' : 'var(--g-node)' }} stroke={arcColor} strokeWidth={3.5} />
                <text y={6} textAnchor="middle" className="fill-amber-100 font-display text-[18px] font-bold">
                  {chapter.chapter_number}
                </text>

                {lines.map((line, i) => (
                  <text
                    key={i}
                    x={vertical ? R + 14 : 0}
                    y={vertical ? 2 + i * 15 : R + 20 + i * 15}
                    textAnchor={vertical ? 'start' : 'middle'}
                    className="fill-amber-100/90 text-[12.5px]"
                    style={{ stroke: 'var(--g-halo)' }}
                    strokeWidth={4}
                    paintOrder="stroke"
                  >
                    {line}
                  </text>
                ))}

                {others.slice(0, MAX_DOTS).map((other, i) => (
                  <circle
                    key={other.id}
                    cx={vertical ? R + 20 + i * 14 : (i - (Math.min(others.length, MAX_DOTS) - 1) / 2) * 14}
                    cy={vertical ? 2 + lines.length * 15 + 6 : R + 20 + lines.length * 15 + 4}
                    r={5}
                    fill={other.color}
                  >
                    <title>Aussi dans l’arc « {other.name} »</title>
                  </circle>
                ))}
              </g>
            );
          })}

          {showOfficialChapters && (
            <g
              transform={`translate(${at(visibleChapters.length).x} ${at(visibleChapters.length).y})`}
              role="button"
              tabIndex={0}
              aria-label="Ajouter des chapitres à cet arc"
              className="cursor-pointer outline-none"
              onClick={() => {
                if (!wasDrag()) onAddClick();
              }}
              onKeyDown={(event) => onKey(event, onAddClick)}
            >
              <circle r={R} style={{ fill: 'var(--g-node-bg)' }} stroke={arcColor} strokeWidth={2.5} strokeDasharray="6 6" opacity={0.85} />
              <path d="M-11 0h22M0 -11v22" stroke={arcColor} strokeWidth={3.5} strokeLinecap="round" />
              <text
                x={vertical ? R + 14 : 0}
                y={vertical ? 5 : R + 20}
                textAnchor={vertical ? 'start' : 'middle'}
                className="fill-amber-300/80 text-[12.5px] font-semibold"
                style={{ stroke: 'var(--g-halo)' }}
                strokeWidth={4}
                paintOrder="stroke"
              >
                Ajouter
              </text>
            </g>
          )}

          {showDraftPlane && (
            <g aria-label="Éléments brouillons de l’arc">
              {!isDraftArc && (
                <text
                  x={draftPlaneOffset.x}
                  y={draftPlaneOffset.y - 26}
                  className="fill-slate-300/75 font-mono text-[10px] uppercase tracking-widest"
                >
                  Plan brouillon
                </text>
              )}

              {visibleDraftItems.map((item, idx) => {
                const pos = vertical
                  ? { x: draftPlaneOffset.x, y: idx * 92 }
                  : { x: idx * 165, y: draftPlaneOffset.y };
                const lines = wrapText(item.title || 'Sans titre', 18, 2);
                const free = item.arcId == null || !item.arcType;
                const selected = selectedDraftItemId === item.id;
                const hasText = Boolean(item.content && item.content.trim());
                const kindLabel =
                  item.kind === 'idea' && free ? 'Idée libre' : KIND_LABEL[item.kind];

                return (
                  <g
                    key={`draft-item-${item.id}`}
                    transform={`translate(${pos.x} ${pos.y})`}
                    role="button"
                    tabIndex={0}
                    aria-label={`${kindLabel} brouillon : ${item.title}. Ouvrir l’éditeur`}
                    aria-pressed={selected}
                    className="cursor-pointer outline-none"
                    onClick={() => {
                      if (!wasDrag()) onDraftChapterClick?.(item.id);
                    }}
                    onKeyDown={(event) => onKey(event, () => onDraftChapterClick?.(item.id))}
                  >
                    <title>{`${item.title || 'Sans titre'} — cliquer pour ouvrir l’éditeur`}</title>
                    {selected && (
                      <rect
                        x={-5}
                        y={-5}
                        width={DRAFT_W + 10}
                        height={DRAFT_H + 10}
                        rx={16}
                        fill="none"
                        style={{ stroke: 'var(--g-ring)' }}
                        strokeWidth={2}
                      />
                    )}
                    <rect
                      width={DRAFT_W}
                      height={DRAFT_H}
                      rx={12}
                      style={{ fill: 'var(--g-draft)' }}
                      stroke={arcColor}
                      strokeWidth={1.8}
                      strokeDasharray="6 4"
                    />
                    <text x={12} y={18} className="fill-slate-400 font-mono text-[9px] uppercase tracking-wider">
                      {kindLabel}
                    </text>
                    {hasText && (
                      <circle cx={DRAFT_W - 12} cy={14} r={3.5} fill={arcColor}>
                        <title>Contient du texte</title>
                      </circle>
                    )}
                    {lines.map((line, i) => (
                      <text key={i} x={12} y={34 + i * 14} className="fill-slate-100 text-[11.5px]">
                        {line}
                      </text>
                    ))}
                  </g>
                );
              })}

              {canAddDraft && (
                <g transform={`translate(${addDraftPos.x} ${addDraftPos.y})`}>
                  <g
                    role="button"
                    tabIndex={0}
                    aria-label="Ajouter un élément brouillon : choisir chapitre, scène ou idée"
                    aria-haspopup="menu"
                    aria-expanded={menuOpen}
                    className="cursor-pointer outline-none"
                    onClick={() => {
                      if (!wasDrag()) setMenuOpen((v) => !v);
                    }}
                    onKeyDown={(event) => onKey(event, () => setMenuOpen((v) => !v))}
                  >
                    <rect
                      width={DRAFT_W}
                      height={DRAFT_H}
                      rx={12}
                      style={{ fill: 'var(--g-draft)' }}
                      stroke={arcColor}
                      strokeWidth={menuOpen ? 2.6 : 1.8}
                      strokeDasharray="6 4"
                      opacity={0.85}
                    />
                    <text x={DRAFT_W / 2} y={30} textAnchor="middle" className="fill-slate-200 text-[12px] font-semibold">
                      + Ajouter {menuOpen ? '▴' : '▾'}
                    </text>
                    <text x={DRAFT_W / 2} y={47} textAnchor="middle" className="fill-slate-400 text-[10px]">
                      chapitre · scène · idée
                    </text>
                  </g>

                  {menuOpen && (
                    <g transform={`translate(0 ${DRAFT_H + 8})`} role="menu" aria-label="Type d’élément à ajouter">
                      {KIND_ORDER.map((kind, i) => {
                        const choose = () => {
                          setMenuOpen(false);
                          onAddDraftItemClick?.(kind);
                        };
                        return (
                          <g
                            key={kind}
                            transform={`translate(0 ${i * MENU_ROW})`}
                            role="menuitem"
                            tabIndex={0}
                            aria-label={`Ajouter ${KIND_LABEL[kind].toLowerCase()}`}
                            className="cursor-pointer outline-none"
                            onClick={() => {
                              if (!wasDrag()) choose();
                            }}
                            onKeyDown={(event) => onKey(event, choose)}
                          >
                            <title>{KIND_HINT[kind]}</title>
                            <rect width={DRAFT_W} height={26} rx={8} style={{ fill: 'var(--g-draft-2)' }} stroke={arcColor} strokeWidth={1.4} />
                            <text x={12} y={17} className="fill-slate-100 text-[12px] font-semibold">
                              {KIND_LABEL[kind]}
                            </text>
                            <text x={DRAFT_W - 10} y={17} textAnchor="end" className="fill-slate-400 text-[10px]">
                              {KIND_SHORT[kind]}
                            </text>
                          </g>
                        );
                      })}
                    </g>
                  )}
                </g>
              )}
            </g>
          )}

          {visibleChapters.length === 0 && visibleDraftItems.length === 0 && !isDraftArc && (
            <text
              x={0}
              y={vertical ? 70 : -60}
              textAnchor="middle"
              className="fill-amber-200/50 text-[13px] italic"
            >
              {officialArcIds.length === 0
                ? 'Aucun chapitre dans cet arc pour l’instant.'
                : 'Aucun élément affiché dans cet arc pour l’instant.'}
            </text>
          )}
        </>
      )}
    </GraphCanvas>
  );
}