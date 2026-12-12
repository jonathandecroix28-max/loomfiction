import { useMemo, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent as ReactPointerEvent } from 'react';
import type { ChapterResponse } from '../../../types/chapter';
import type { Arc, GraphSelection } from '../../../types/arc';
import type { DraftArc, DraftChapter, DraftChapterKind, DraftLayerSettings } from '../../../types/draft';
import { GraphCanvas, type Box } from '../../../components/graph/GraphCanvas';
import { wrapText } from '../utils/svgText';
import { KIND_HINT, KIND_LABEL, KIND_ORDER, KIND_SHORT } from '../utils/draftKinds';

/** Duite d’une fiche, déjà convertie en texte brut pour le graphe. */
export interface SheetPinCard {
  id: number;
  name: string;
  text: string;
}

/** Fiche existante épinglée sur le graphe. */
export interface SheetPin {
  id: number;
  name: string;
  color: string;
  expanded?: boolean;
  cards?: SheetPinCard[];
}

export interface GraphElementLink {
  id: string;
  from: string;
  to: string;
}

type Pos = { x: number; y: number };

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
  /** Plan « fiches » : fiches déjà placées sur cet arc. */
  sheetPins?: SheetPin[];
  showSheets?: boolean;
  selectedSheetId?: number | null;
  onSheetClick?: (sheetId: number) => void;
  onAddSheetClick?: () => void;
  onToggleSheetExpanded?: (sheetId: number) => void;
  /** Positions déplacées à la main (clés `chapter:ID`, `draft:ID`, `sheet:ID`). */
  nodePositions?: Record<string, Pos>;
  onMoveNode?: (nodeKey: string, pos: Pos) => void;
  /** Liens libres entre éléments de cet arc. */
  elementLinks?: GraphElementLink[];
  onCreateElementLink?: (fromKey: string, toKey: string) => void;
  onDeleteElementLink?: (linkId: string) => void;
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
const SHEET_W = 134;
const SHEET_H = 56;
const EXP_W = 280;
const EXP_HEADER = 42;
const EXP_MAX_CARDS = 6;
const GRID = 10;
const DRAG_PX = 4;

const snap = (v: number) => Math.round(v / GRID) * GRID;

const chapterKey = (id: number) => `chapter:${id}`;
const draftKey = (id: number) => `draft:${id}`;
const sheetKey = (id: number) => `sheet:${id}`;

interface NodeBox {
  key: string;
  x: number;
  y: number;
  w: number;
  h: number;
  round?: boolean;
}

/** Mise en page d’une fiche dépliée : une ligne de titre, puis chaque duite avec son extrait. */
function expandedLayout(pin: SheetPin) {
  const cards = pin.cards ?? [];
  const shown = cards.slice(0, EXP_MAX_CARDS);
  let y = EXP_HEADER;
  const blocks = shown.map((card) => {
    const name = wrapText(card.name || 'Sans titre', 34, 1)[0] ?? '';
    const lines = card.text ? wrapText(card.text, 40, 4) : [];
    const block = { y, name, lines };
    y += 20 + lines.length * 14 + 10;
    return block;
  });
  if (cards.length === 0) y += 26;
  const more = cards.length - shown.length;
  if (more > 0) y += 22;
  return { blocks, more, empty: cards.length === 0, h: y + 6 };
}

function edgePoint(box: NodeBox, toward: Pos): Pos {
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  const dx = toward.x - cx;
  const dy = toward.y - cy;
  if (dx === 0 && dy === 0) return { x: cx, y: cy };
  if (box.round) {
    const t = (R + 4) / Math.hypot(dx, dy);
    return { x: cx + dx * t, y: cy + dy * t };
  }
  const tx = dx === 0 ? Infinity : (box.w / 2 + 4) / Math.abs(dx);
  const ty = dy === 0 ? Infinity : (box.h / 2 + 4) / Math.abs(dy);
  const t = Math.min(tx, ty);
  return { x: cx + dx * t, y: cy + dy * t };
}

const centerOf = (b: NodeBox): Pos => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });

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
  sheetPins = [],
  showSheets = false,
  selectedSheetId = null,
  onSheetClick,
  onAddSheetClick,
  onToggleSheetExpanded,
  nodePositions = {},
  onMoveNode,
  elementLinks = [],
  onCreateElementLink,
  onDeleteElementLink,
  onChapterClick,
  onDraftChapterClick,
  onAddClick,
  onAddDraftItemClick,
  onBackgroundClick,
}: Props) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [live, setLive] = useState<({ key: string } & Pos) | null>(null);
  const [linkDrag, setLinkDrag] = useState<({ from: string } & Pos) | null>(null);
  const [selectedLinkId, setSelectedLinkId] = useState<string | null>(null);

  const dragRef = useRef<{
    key: string;
    pointerId: number;
    startX: number;
    startY: number;
    offX: number;
    offY: number;
    moved: boolean;
    /** Distance (px) avant de considérer un geste comme un déplacement : plus large au doigt. */
    threshold: number;
  } | null>(null);
  const linkRef = useRef<{ from: string; pointerId: number } | null>(null);
  const suppressClick = useRef(false);

  const showOfficialChapters = !isDraftArc && (layers?.showOfficialChapters ?? true);
  const showDraftChapters = layers?.showDraftChapters ?? true;
  const showFreeIdeas = layers?.showFreeIdeas ?? true;
  const canAddDraft = Boolean(onAddDraftItemClick);
  const canLink = Boolean(onCreateElementLink);

  const officialArcIds = useMemo(() => {
    if (isDraftArc) return [];
    return 'chapterIds' in arc && Array.isArray(arc.chapterIds) ? arc.chapterIds : [];
  }, [arc, isDraftArc]);

  const visibleChapters = useMemo(
    () => (showOfficialChapters ? chapters : []),
    [chapters, showOfficialChapters],
  );

  // Un élément rattaché à CET arc suit le calque « chapitres & scènes » ; une idée libre, le calque « idées libres ».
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

  const canAddSheet = Boolean(onAddSheetClick);
  const showSheetPlane = showSheets && (canAddSheet || sheetPins.length > 0);

  const total = visibleChapters.length + 1;
  const step = vertical ? STEP_V : STEP_H;

  const draftPlaneOffset = isDraftArc
    ? { x: 0, y: 0 }
    : vertical
      ? { x: 210, y: 0 }
      : { x: 0, y: 155 };

  // 3e plan : au-dessus de la ligne en horizontal ; en vertical (mobile), dans la colonne de droite,
  // sous le plan brouillon, pour garder une vue étroite et lisible.
  const draftRailBottom = visibleDraftItems.length * 92 + (canAddDraft ? 175 : 0);
  const sheetPlaneOffset = vertical
    ? { x: 210, y: isDraftArc || !showDraftPlane ? 0 : draftRailBottom + 44 }
    : { x: 0, y: -150 };

  // Placement automatique des fiches : une fiche dépliée occupe plus de place, les suivantes se décalent.
  const sheetLayout = useMemo(() => {
    let cursor = 0;
    let extra = 0;
    const items = sheetPins.map((pin) => {
      const exp = pin.expanded ? expandedLayout(pin) : null;
      const w = exp ? EXP_W : SHEET_W;
      const h = exp ? exp.h : SHEET_H;
      // En horizontal, la fiche dépliée grandit vers le haut pour ne pas recouvrir l’arc.
      const pos = vertical
        ? { x: sheetPlaneOffset.x, y: sheetPlaneOffset.y + cursor }
        : { x: cursor, y: sheetPlaneOffset.y + SHEET_H - h };
      cursor += (vertical ? h : w) + 18;
      if (!vertical) extra = Math.max(extra, h - SHEET_H);
      return { pin, exp, w, h, pos };
    });
    const addPos = vertical
      ? { x: sheetPlaneOffset.x, y: sheetPlaneOffset.y + cursor }
      : { x: cursor, y: sheetPlaneOffset.y };
    const maxW = items.reduce((m, it) => Math.max(m, it.w), SHEET_W);
    return { items, addPos, maxW, length: cursor + (canAddSheet ? SHEET_H : 0), extra };
  }, [sheetPins, vertical, sheetPlaneOffset.x, sheetPlaneOffset.y, canAddSheet]);

  const base = useMemo<Box>(() => {
    const length = Math.max(0, (total - 1) * step);

    // Mobile : une vue étroite, calée sur ce qui est réellement affiché (colonnes chapitres | brouillons / fiches).
    if (vertical) {
      const right = Math.max(
        isDraftArc ? 0 : 230,
        showDraftPlane ? draftPlaneOffset.x + DRAFT_W : 0,
        showSheetPlane ? sheetPlaneOffset.x + sheetLayout.maxW : 0,
      );
      const bottom = Math.max(
        length + R + 70,
        showDraftPlane ? draftRailBottom : 0,
        showSheetPlane ? sheetPlaneOffset.y + sheetLayout.length : 0,
      );
      const w = 90 + right + 50;
      return { x: -90, y: -90, w, h: Math.min(bottom + 150, w * 2.4) };
    }

    const draftLength = draftSlots * 168 + (canAddDraft ? 110 : 0);
    const draftShift = showDraftPlane ? 160 : 0;
    const sheetLength = showSheetPlane ? sheetLayout.length : 0;
    const sheetShift = showSheetPlane ? 160 + sheetLayout.extra : 0;
    const longest = Math.max(length, draftLength, sheetLength);
    return {
      x: -100,
      y: -110 - sheetShift,
      w: Math.min(longest + 240, 280 * 3.4),
      h: 290 + draftShift + sheetShift,
    };
  }, [
    total,
    step,
    vertical,
    isDraftArc,
    draftSlots,
    canAddDraft,
    showDraftPlane,
    showSheetPlane,
    sheetLayout,
    draftRailBottom,
    draftPlaneOffset.x,
    sheetPlaneOffset.x,
    sheetPlaneOffset.y,
  ]);

  const at = (index: number): Pos => (vertical ? { x: 0, y: index * step } : { x: index * step, y: 0 });
  // Un arc brouillon n’a pas de chapitres officiels : on ignore donc ses ids pour la comparaison.
  const sharedArcs = (chapterId: number) =>
    allArcs.filter((a) => (isDraftArc || a.id !== arc.id) && a.chapterIds.includes(chapterId));

  const onKey = (event: KeyboardEvent, action: () => void) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      action();
    }
  };

  const defaultDraftPos = (idx: number): Pos =>
    vertical ? { x: draftPlaneOffset.x, y: idx * 92 } : { x: idx * 165, y: draftPlaneOffset.y };

  const addDraftPos: Pos = vertical
    ? { x: draftPlaneOffset.x, y: visibleDraftItems.length * 92 }
    : { x: visibleDraftItems.length * 165, y: draftPlaneOffset.y };

  /** Position effective : déplacement en cours > position enregistrée > placement automatique. */
  const posOf = (key: string, fallback: Pos): Pos =>
    live?.key === key ? { x: live.x, y: live.y } : (nodePositions[key] ?? fallback);

  // Boîtes de tous les éléments visibles : sert aux liens et à la détection de la cible.
  const boxes = new Map<string, NodeBox>();
  visibleChapters.forEach((chapter, index) => {
    const p = at(index);
    boxes.set(chapterKey(chapter.id), { key: chapterKey(chapter.id), x: p.x - R, y: p.y - R, w: R * 2, h: R * 2, round: true });
  });
  visibleDraftItems.forEach((item, idx) => {
    const p = posOf(draftKey(item.id), defaultDraftPos(idx));
    boxes.set(draftKey(item.id), { key: draftKey(item.id), x: p.x, y: p.y, w: DRAFT_W, h: DRAFT_H });
  });
  if (showSheetPlane) {
    sheetLayout.items.forEach((it) => {
      const p = posOf(sheetKey(it.pin.id), it.pos);
      boxes.set(sheetKey(it.pin.id), { key: sheetKey(it.pin.id), x: p.x, y: p.y, w: it.w, h: it.h });
    });
  }

  const nodeAt = (x: number, y: number, excludeKey: string): NodeBox | null => {
    const list = Array.from(boxes.values()).reverse();
    for (const b of list) {
      if (b.key === excludeKey) continue;
      if (b.round) {
        const c = centerOf(b);
        if (Math.hypot(x - c.x, y - c.y) <= R + 6) return b;
      } else if (x >= b.x - 4 && x <= b.x + b.w + 4 && y >= b.y - 4 && y <= b.y + b.h + 4) {
        return b;
      }
    }
    return null;
  };

  const linkHoverTarget = linkDrag ? nodeAt(linkDrag.x, linkDrag.y, linkDrag.from) : null;

  const arcColor = arc.color || '#94a3b8';

  return (
    <GraphCanvas
      key={`arc-${isDraftArc ? 'draft' : 'official'}-${arc.id}-${vertical ? 'v' : 'h'}-${total}-${visibleDraftItems.length}-s${showSheetPlane ? sheetPins.length : 0}-x${sheetLayout.extra > 0 ? 1 : 0}`}
      base={base}
      ariaLabel={`Chapitres de l’arc ${arc.name}`}
      onBackgroundClick={() => {
        setMenuOpen(false);
        setSelectedLinkId(null);
        onBackgroundClick();
      }}
    >
      {({ wasDrag, toGraph }) => {
        // ----- déplacement d’un élément -----
        const startNodeDrag = (event: ReactPointerEvent<SVGGElement>, key: string, pos: Pos) => {
          if (!onMoveNode) return;
          event.stopPropagation();
          event.currentTarget.setPointerCapture(event.pointerId);
          const p = toGraph(event.clientX, event.clientY);
          dragRef.current = {
            key,
            pointerId: event.pointerId,
            startX: event.clientX,
            startY: event.clientY,
            offX: p.x - pos.x,
            offY: p.y - pos.y,
            moved: false,
            threshold: event.pointerType === 'touch' ? 10 : DRAG_PX,
          };
          suppressClick.current = false;
        };

        const moveNodeDrag = (event: ReactPointerEvent<SVGGElement>) => {
          const d = dragRef.current;
          if (!d || d.pointerId !== event.pointerId) return;
          if (!d.moved && Math.hypot(event.clientX - d.startX, event.clientY - d.startY) < d.threshold) return;
          d.moved = true;
          const p = toGraph(event.clientX, event.clientY);
          setLive({ key: d.key, x: snap(p.x - d.offX), y: snap(p.y - d.offY) });
        };

        const endNodeDrag = (event: ReactPointerEvent<SVGGElement>) => {
          const d = dragRef.current;
          if (!d || d.pointerId !== event.pointerId) return;
          dragRef.current = null;
          if (!d.moved) return;
          suppressClick.current = true;
          const p = toGraph(event.clientX, event.clientY);
          onMoveNode?.(d.key, { x: snap(p.x - d.offX), y: snap(p.y - d.offY) });
          setLive(null);
          // Le clic qui suit le relâchement est ignoré ; on réarme juste après.
          window.setTimeout(() => {
            suppressClick.current = false;
          }, 0);
        };

        // ----- création d’un lien : on tire la poignée vers un autre élément -----
        const startLink = (event: ReactPointerEvent<SVGGElement>, from: string) => {
          event.stopPropagation();
          event.currentTarget.setPointerCapture(event.pointerId);
          const p = toGraph(event.clientX, event.clientY);
          linkRef.current = { from, pointerId: event.pointerId };
          setLinkDrag({ from, x: p.x, y: p.y });
        };

        const moveLink = (event: ReactPointerEvent<SVGGElement>) => {
          const l = linkRef.current;
          if (!l || l.pointerId !== event.pointerId) return;
          const p = toGraph(event.clientX, event.clientY);
          setLinkDrag({ from: l.from, x: p.x, y: p.y });
        };

        const endLink = (event: ReactPointerEvent<SVGGElement>) => {
          const l = linkRef.current;
          if (!l || l.pointerId !== event.pointerId) return;
          linkRef.current = null;
          const p = toGraph(event.clientX, event.clientY);
          const target = nodeAt(p.x, p.y, l.from);
          setLinkDrag(null);
          if (target) onCreateElementLink?.(l.from, target.key);
        };

        /** Petite poignée ronde : à tirer vers un autre élément pour les relier. */
        const handleAt = (key: string, cx: number, cy: number) =>
          canLink ? (
            <g
              role="button"
              aria-label="Relier à un autre élément : tirer vers sa cible"
              className="cursor-crosshair outline-none"
              style={{ touchAction: 'none' }}
              onPointerDown={(e) => startLink(e, key)}
              onPointerMove={moveLink}
              onPointerUp={endLink}
              onPointerCancel={endLink}
              onClick={(e) => e.stopPropagation()}
            >
              <title>Tirer vers un autre élément pour les relier</title>
              <circle cx={cx} cy={cy} r={13} fill="transparent" />
              <circle cx={cx} cy={cy} r={5.5} fill="#1c1411" stroke="#e2e8f0" strokeWidth={1.6} opacity={0.9} />
            </g>
          ) : null;

        const clickGuard = (action: () => void) => () => {
          if (wasDrag() || suppressClick.current) {
            suppressClick.current = false;
            return;
          }
          action();
        };

        return (
          <>
            <defs>
              <marker id="chapter-arrow" viewBox="0 0 14 14" refX={12} refY={7} markerWidth={14} markerHeight={14} markerUnits="userSpaceOnUse" orient="auto">
                <path d="M1 1L13 7L1 13z" fill={arcColor} />
              </marker>
              <marker id="element-link-arrow" viewBox="0 0 12 12" refX={10} refY={6} markerWidth={11} markerHeight={11} markerUnits="userSpaceOnUse" orient="auto">
                <path d="M1 1L11 6L1 11z" fill="#e2e8f0" />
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

            {/* Liens libres entre éléments */}
            {elementLinks.map((link) => {
              const a = boxes.get(link.from);
              const b = boxes.get(link.to);
              if (!a || !b) return null; // l’un des deux éléments est masqué ou supprimé
              const p1 = edgePoint(a, centerOf(b));
              const p2 = edgePoint(b, centerOf(a));
              const selected = selectedLinkId === link.id;
              const mid = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
              return (
                <g key={`elink-${link.id}`}>
                  <line
                    x1={p1.x}
                    y1={p1.y}
                    x2={p2.x}
                    y2={p2.y}
                    stroke={selected ? '#fcd34d' : '#e2e8f0'}
                    strokeWidth={selected ? 2.6 : 1.8}
                    strokeDasharray="6 4"
                    markerEnd="url(#element-link-arrow)"
                    opacity={selected ? 1 : 0.7}
                  />
                  <line
                    x1={p1.x}
                    y1={p1.y}
                    x2={p2.x}
                    y2={p2.y}
                    stroke="transparent"
                    strokeWidth={16}
                    className="cursor-pointer"
                    onClick={clickGuard(() => setSelectedLinkId(selected ? null : link.id))}
                  />
                  {selected && onDeleteElementLink && (
                    <g
                      transform={`translate(${mid.x} ${mid.y})`}
                      role="button"
                      tabIndex={0}
                      aria-label="Supprimer ce lien"
                      className="cursor-pointer outline-none"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedLinkId(null);
                        onDeleteElementLink(link.id);
                      }}
                      onKeyDown={(event) => onKey(event, () => onDeleteElementLink(link.id))}
                    >
                      <title>Supprimer ce lien</title>
                      <circle r={11} fill="#7f1d1d" stroke="#fca5a5" strokeWidth={1.5} />
                      <path d="M-4 -4L4 4M4 -4L-4 4" stroke="#fee2e2" strokeWidth={2} strokeLinecap="round" />
                    </g>
                  )}
                </g>
              );
            })}

            {linkDrag && boxes.get(linkDrag.from) && (
              <line
                x1={centerOf(boxes.get(linkDrag.from)!).x}
                y1={centerOf(boxes.get(linkDrag.from)!).y}
                x2={linkDrag.x}
                y2={linkDrag.y}
                stroke="#fcd34d"
                strokeWidth={2}
                strokeDasharray="4 4"
                pointerEvents="none"
              />
            )}

            {visibleChapters.map((chapter, index) => {
              const p = at(index);
              const selected = selection?.type === 'chapter' && selection.id === chapter.id;
              const lines = wrapText(chapter.title, vertical ? 24 : 16, 2);
              const others = sharedArcs(chapter.id);
              const k = chapterKey(chapter.id);

              return (
                <g
                  key={chapter.id}
                  transform={`translate(${p.x} ${p.y})`}
                  role="button"
                  tabIndex={0}
                  aria-label={`Chapitre ${chapter.chapter_number} : ${chapter.title}`}
                  aria-pressed={selected}
                  className="cursor-pointer outline-none"
                  onClick={clickGuard(() => onChapterClick(chapter.id))}
                  onKeyDown={(event) => onKey(event, () => onChapterClick(chapter.id))}
                >
                  <title>{chapter.title}</title>
                  {linkHoverTarget?.key === k && <circle r={R + 10} fill="none" stroke="#fcd34d" strokeWidth={2} strokeDasharray="4 3" />}
                  {selected && <circle r={R + 8} fill="none" stroke="#fcd34d" strokeWidth={2} />}
                  <circle r={R} fill={selected ? '#78350f' : '#231915'} stroke={arcColor} strokeWidth={3.5} />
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
                      stroke="#1c1411"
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

                  {handleAt(k, R * 0.75, -R * 0.75)}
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
                onClick={clickGuard(onAddClick)}
                onKeyDown={(event) => onKey(event, onAddClick)}
              >
                <circle r={R} fill="#1c1411" stroke={arcColor} strokeWidth={2.5} strokeDasharray="6 6" opacity={0.85} />
                <path d="M-11 0h22M0 -11v22" stroke={arcColor} strokeWidth={3.5} strokeLinecap="round" />
                <text
                  x={vertical ? R + 14 : 0}
                  y={vertical ? 5 : R + 20}
                  textAnchor={vertical ? 'start' : 'middle'}
                  className="fill-amber-300/80 text-[12.5px] font-semibold"
                  stroke="#1c1411"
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
                  const k = draftKey(item.id);
                  const pos = posOf(k, defaultDraftPos(idx));
                  const lines = wrapText(item.title || 'Sans titre', 18, 2);
                  const free = item.arcId == null || !item.arcType;
                  const selected = selectedDraftItemId === item.id;
                  const hasText = Boolean(item.content && item.content.trim());
                  const kindLabel = item.kind === 'idea' && free ? 'Idée libre' : KIND_LABEL[item.kind];
                  const open = () => onDraftChapterClick?.(item.id);

                  return (
                    <g
                      key={`draft-item-${item.id}`}
                      transform={`translate(${pos.x} ${pos.y})`}
                      role="button"
                      tabIndex={0}
                      aria-label={`${kindLabel} brouillon : ${item.title}. Ouvrir l’éditeur`}
                      aria-pressed={selected}
                      className={onMoveNode ? 'cursor-grab outline-none active:cursor-grabbing' : 'cursor-pointer outline-none'}
                      style={{ touchAction: 'none' }}
                      onPointerDown={(e) => startNodeDrag(e, k, pos)}
                      onPointerMove={moveNodeDrag}
                      onPointerUp={endNodeDrag}
                      onPointerCancel={endNodeDrag}
                      onClick={clickGuard(open)}
                      onKeyDown={(event) => onKey(event, open)}
                    >
                      <title>{`${item.title || 'Sans titre'} — cliquer pour ouvrir l’éditeur, glisser pour déplacer`}</title>
                      {linkHoverTarget?.key === k && (
                        <rect x={-6} y={-6} width={DRAFT_W + 12} height={DRAFT_H + 12} rx={16} fill="none" stroke="#fcd34d" strokeWidth={2} strokeDasharray="4 3" />
                      )}
                      {selected && (
                        <rect x={-5} y={-5} width={DRAFT_W + 10} height={DRAFT_H + 10} rx={16} fill="none" stroke="#fcd34d" strokeWidth={2} />
                      )}
                      <rect width={DRAFT_W} height={DRAFT_H} rx={12} fill="#0f172a" stroke={arcColor} strokeWidth={1.8} strokeDasharray="6 4" />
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
                      {handleAt(k, DRAFT_W, DRAFT_H / 2)}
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
                      onClick={clickGuard(() => setMenuOpen((v) => !v))}
                      onKeyDown={(event) => onKey(event, () => setMenuOpen((v) => !v))}
                    >
                      <rect
                        width={DRAFT_W}
                        height={DRAFT_H}
                        rx={12}
                        fill="#0f172a"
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
                              onClick={clickGuard(choose)}
                              onKeyDown={(event) => onKey(event, choose)}
                            >
                              <title>{KIND_HINT[kind]}</title>
                              <rect width={DRAFT_W} height={26} rx={8} fill="#1e293b" stroke={arcColor} strokeWidth={1.4} />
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

            {showSheetPlane && (
              <g aria-label="Fiches placées sur l’arc">
                <text
                  x={sheetPlaneOffset.x}
                  y={vertical ? sheetPlaneOffset.y - 26 : sheetPlaneOffset.y + SHEET_H + 16}
                  className="fill-amber-300/70 font-mono text-[10px] uppercase tracking-widest"
                >
                  Plan fiches
                </text>

                {sheetLayout.items.map((it) => {
                  const { pin, exp, w, h } = it;
                  const k = sheetKey(pin.id);
                  const pos = posOf(k, it.pos);
                  const selected = selectedSheetId === pin.id;
                  const toggle = () => onToggleSheetExpanded?.(pin.id);
                  const open = () => onSheetClick?.(pin.id);
                  const lines = wrapText(pin.name || 'Sans titre', 17, 2);

                  return (
                    <g
                      key={`sheet-pin-${pin.id}`}
                      transform={`translate(${pos.x} ${pos.y})`}
                      role="button"
                      tabIndex={0}
                      aria-label={`Fiche : ${pin.name}${exp ? ' (dépliée)' : ''}`}
                      aria-pressed={selected}
                      className={onMoveNode ? 'cursor-grab outline-none active:cursor-grabbing' : 'cursor-pointer outline-none'}
                      style={{ touchAction: 'none' }}
                      onPointerDown={(e) => startNodeDrag(e, k, pos)}
                      onPointerMove={moveNodeDrag}
                      onPointerUp={endNodeDrag}
                      onPointerCancel={endNodeDrag}
                      onClick={clickGuard(open)}
                      onKeyDown={(event) => onKey(event, open)}
                    >
                      <title>{`${pin.name} — cliquer pour le détail, glisser pour déplacer`}</title>
                      {linkHoverTarget?.key === k && (
                        <rect x={-6} y={-6} width={w + 12} height={h + 12} rx={16} fill="none" stroke="#fcd34d" strokeWidth={2} strokeDasharray="4 3" />
                      )}
                      {selected && <rect x={-4} y={-4} width={w + 8} height={h + 8} rx={14} fill="none" stroke="#fcd34d" strokeWidth={2} />}

                      {exp ? (
                        <>
                          <rect width={w} height={h} rx={10} fill="#231915" stroke={pin.color} strokeWidth={2} />
                          <path d={`M10 0H${w - 10}a10 10 0 0 1 10 10V${EXP_HEADER - 6}H0V10A10 10 0 0 1 10 0z`} fill={pin.color} opacity={0.18} />
                          <text x={12} y={16} className="fill-amber-300/70 font-mono text-[9px] uppercase tracking-wider">
                            Fiche
                          </text>
                          <text x={12} y={33} className="fill-amber-100 text-[13px] font-semibold">
                            {wrapText(pin.name || 'Sans titre', 26, 1)[0]}
                          </text>

                          {exp.empty && (
                            <text x={12} y={EXP_HEADER + 18} className="fill-amber-200/50 text-[11px] italic">
                              Aucune duite tissée.
                            </text>
                          )}
                          {exp.blocks.map((block, bi) => (
                            <g key={bi}>
                              {bi > 0 && <line x1={12} x2={w - 12} y1={block.y - 5} y2={block.y - 5} stroke={pin.color} opacity={0.25} />}
                              <text x={12} y={block.y + 13} className="fill-amber-200 text-[12px] font-semibold">
                                {block.name}
                              </text>
                              {block.lines.map((line, li) => (
                                <text key={li} x={12} y={block.y + 29 + li * 14} className="fill-amber-100/75 text-[11px]">
                                  {line}
                                </text>
                              ))}
                            </g>
                          ))}
                          {exp.more > 0 && (
                            <text x={12} y={h - 12} className="fill-amber-300/70 text-[11px] italic">
                              + {exp.more} autre{exp.more > 1 ? 's' : ''} duite{exp.more > 1 ? 's' : ''} : voir le détail
                            </text>
                          )}
                        </>
                      ) : (
                        <>
                          <path
                            d={`M8 0H${w - 22}L${w} 22V${h - 8}a8 8 0 0 1-8 8H8a8 8 0 0 1-8-8V8a8 8 0 0 1 8-8z`}
                            fill="#231915"
                            stroke={pin.color}
                            strokeWidth={2}
                          />
                          <path d={`M${w - 22} 0V14a8 8 0 0 0 8 8H${w}z`} fill={pin.color} opacity={0.45} />
                          <text x={12} y={16} className="fill-amber-300/70 font-mono text-[9px] uppercase tracking-wider">
                            Fiche
                          </text>
                          {lines.map((line, i) => (
                            <text key={i} x={12} y={32 + i * 13} className="fill-amber-100 text-[11.5px]">
                              {line}
                            </text>
                          ))}
                        </>
                      )}

                      {onToggleSheetExpanded && (
                        <g
                          role="button"
                          tabIndex={0}
                          aria-label={exp ? `Réduire la fiche ${pin.name}` : `Déplier la fiche ${pin.name} : voir toutes ses duites`}
                          aria-expanded={Boolean(exp)}
                          className="cursor-pointer outline-none"
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            toggle();
                          }}
                          onKeyDown={(event) => onKey(event, toggle)}
                        >
                          <title>{exp ? 'Réduire' : 'Déplier toute la fiche'}</title>
                          <circle cx={exp ? w - 18 : w - 14} cy={exp ? 18 : h - 14} r={10} fill="#1c1411" stroke={pin.color} strokeWidth={1.6} />
                          <path
                            d={exp ? `M${w - 23} 20L${w - 18} 15L${w - 13} 20` : `M${w - 19} ${h - 16}L${w - 14} ${h - 11}L${w - 9} ${h - 16}`}
                            fill="none"
                            stroke="#fcd34d"
                            strokeWidth={2}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </g>
                      )}

                      {handleAt(k, w, exp ? Math.min(h / 2, 90) : h / 2)}
                    </g>
                  );
                })}

                {canAddSheet && (
                  <g
                    transform={`translate(${sheetLayout.addPos.x} ${sheetLayout.addPos.y})`}
                    role="button"
                    tabIndex={0}
                    aria-label="Placer une fiche existante sur cet arc"
                    className="cursor-pointer outline-none"
                    onClick={clickGuard(() => onAddSheetClick?.())}
                    onKeyDown={(event) => onKey(event, () => onAddSheetClick?.())}
                  >
                    <rect width={SHEET_W} height={SHEET_H} rx={10} fill="#1c1411" stroke={arcColor} strokeWidth={1.8} strokeDasharray="6 4" opacity={0.85} />
                    <text x={SHEET_W / 2} y={26} textAnchor="middle" className="fill-amber-200 text-[12px] font-semibold">
                      + Fiche
                    </text>
                    <text x={SHEET_W / 2} y={42} textAnchor="middle" className="fill-amber-200/55 text-[10px]">
                      placer une existante
                    </text>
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
        );
      }}
    </GraphCanvas>
  );
}