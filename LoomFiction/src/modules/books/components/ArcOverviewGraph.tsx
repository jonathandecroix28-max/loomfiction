import { useMemo, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent as ReactPointerEvent } from 'react';
import { ARC_LINK_TYPES, type Arc, type ArcLink, type ArcLinkType, type GraphSelection } from '../../../types/arc';
import type { DraftArc, DraftArcLink, DraftLayerSettings } from '../../../types/draft';
import { GraphCanvas, type Box } from '../../../components/graph/GraphCanvas';
import { shorten, wrapText } from '../utils/svgText';

export type NodeRef =
  | { kind: 'official'; id: number }
  | { kind: 'draft'; id: number };

interface Props {
  arcs: Arc[];
  arcLinks: ArcLink[];
  draftArcs?: DraftArc[];
  draftLinks?: DraftArcLink[];
  layers?: DraftLayerSettings;
  vertical: boolean;
  linkType: ArcLinkType;
  linkMode: boolean;
  linkFromRef?: NodeRef | null;
  selectedDraftLinkId?: number | null;
  focusDraftArcId?: number | null;
  selection: GraphSelection | null;
  onArcClick: (arcId: number) => void;
  onDraftArcClick?: (draftArcId: number) => void;
  onDraftArcOpenChapters?: (draftArcId: number) => void;
  onLinkClick: (linkId: number) => void;
  onDraftLinkClick?: (linkId: number) => void;
  onCreateArc: () => void;
  onCreateDraftArc?: () => void;
  onBackgroundClick: () => void;
  onCommitPositions: (positions: Record<number, { x: number; y: number }>) => Promise<void> | void;
  onCommitDraftArcPosition?: (draftArcId: number, pos: { x: number; y: number }) => Promise<void> | void;
  /**
   * Mobile (vertical) : positions propres à l’appareil, clés `arc:ID` et `darc:ID`.
   * Les positions du serveur sont partagées avec le grand écran et ne sont donc jamais modifiées d’ici.
   */
  localPositions?: Record<string, { x: number; y: number }>;
  onCommitLocalPosition?: (key: string, pos: { x: number; y: number }) => void;
  onCreateLink: (fromArcId: number, toArcId: number) => void;
  onCreateDraftLink?: (
    from: { id: number; type: 'official' | 'draft' },
    to: { id: number; type: 'official' | 'draft' },
  ) => void;
}

const W = 250;
const H = 136;
const PH_H = 100;
const GAP_X = 120;
const GAP_Y = 46;
const GAP_ROW = 78;
const SNAP = 10;
const DRAG_PX = 6;

interface Placed {
  x: number;
  y: number;
}

const snap = (value: number) => Math.round(value / SNAP) * SNAP;

function layersOf(arcs: Arc[], links: ArcLink[]): { layers: Map<number, number>; group: Map<number, number> } {
  const ids = new Set(arcs.map((a) => a.id));
  const parent = new Map<number, number>(arcs.map((a) => [a.id, a.id]));
  const find = (id: number): number => {
    let root = id;
    while (parent.get(root) !== root) root = parent.get(root) ?? root;
    parent.set(id, root);
    return root;
  };

  const valid = links.filter((l) => ids.has(l.fromArcId) && ids.has(l.toArcId) && l.fromArcId !== l.toArcId);
  for (const link of valid) {
    if (link.type === 'parallel') parent.set(find(link.fromArcId), find(link.toArcId));
  }

  const preds = new Map<number, Set<number>>();
  for (const arc of arcs) preds.set(find(arc.id), preds.get(find(arc.id)) ?? new Set());
  for (const link of valid) {
    let before: number;
    let after: number;
    if (link.type === 'then') [before, after] = [link.fromArcId, link.toArcId];
    else if (link.type === 'past') [before, after] = [link.toArcId, link.fromArcId];
    else continue;
    const [b, a] = [find(before), find(after)];
    if (b !== a) preds.get(a)?.add(b);
  }

  const memo = new Map<number, number>();
  const visiting = new Set<number>();
  const depth = (root: number): number => {
    const known = memo.get(root);
    if (known !== undefined) return known;
    if (visiting.has(root)) return 0;
    visiting.add(root);
    let d = 0;
    for (const p of preds.get(root) ?? []) d = Math.max(d, depth(p) + 1);
    visiting.delete(root);
    memo.set(root, d);
    return d;
  };

  const layers = new Map<number, number>();
  const group = new Map<number, number>();
  for (const arc of arcs) {
    layers.set(arc.id, depth(find(arc.id)));
    group.set(arc.id, find(arc.id));
  }
  return { layers, group };
}

function autoPositions(arcs: Arc[], links: ArcLink[], vertical: boolean): Map<number, Placed> {
  const { layers, group } = layersOf(arcs, links);
  const byLayer = new Map<number, Arc[]>();
  for (const arc of arcs) {
    const layer = layers.get(arc.id) ?? 0;
    byLayer.set(layer, [...(byLayer.get(layer) ?? []), arc]);
  }

  const perColumn = vertical ? 1 : 4;
  const columns: Arc[][] = [];
  for (const layer of [...byLayer.keys()].sort((a, b) => a - b)) {
    const list = (byLayer.get(layer) ?? []).sort(
      (a, b) => (group.get(a.id) ?? 0) - (group.get(b.id) ?? 0) || a.id - b.id,
    );
    for (let i = 0; i < list.length; i += perColumn) columns.push(list.slice(i, i + perColumn));
  }

  const positions = new Map<number, Placed>();
  const tallest = Math.max(1, ...columns.map((c) => c.length));
  const maxHeight = tallest * H + (tallest - 1) * GAP_Y;
  columns.forEach((column, ci) => {
    if (vertical) {
      positions.set(column[0].id, { x: 0, y: ci * (H + GAP_ROW) });
      return;
    }
    const top = (maxHeight - (column.length * H + (column.length - 1) * GAP_Y)) / 2;
    column.forEach((arc, row) => positions.set(arc.id, { x: ci * (W + GAP_X), y: top + row * (H + GAP_Y) }));
  });
  return positions;
}

function effectivePositions(arcs: Arc[], links: ArcLink[], vertical: boolean): Map<number, Placed> {
  // Mobile : toujours la colonne automatique (les positions manuelles viennent d’un grand écran).
  if (vertical) return autoPositions(arcs, links, vertical);
  const manual = arcs.filter((a) => typeof a.x === 'number' && typeof a.y === 'number');
  if (manual.length === 0) return autoPositions(arcs, links, vertical);

  const positions = new Map<number, Placed>(manual.map((a) => [a.id, { x: a.x as number, y: a.y as number }]));
  const missing = arcs.filter((a) => !positions.has(a.id));
  if (missing.length > 0) {
    const all = [...positions.values()];
    const left = Math.min(...all.map((p) => p.x));
    const bottom = Math.max(...all.map((p) => p.y)) + H + 80;
    missing.forEach((arc, i) => positions.set(arc.id, { x: left + i * (W + 60), y: bottom }));
  }
  return positions;
}

const cubicMid = (p0: Placed, p1: Placed, p2: Placed, p3: Placed): Placed => ({
  x: (p0.x + 3 * p1.x + 3 * p2.x + p3.x) / 8,
  y: (p0.y + 3 * p1.y + 3 * p2.y + p3.y) / 8,
});

function route(a: Placed, b: Placed, shift: number) {
  const ca = { x: a.x + W / 2, y: a.y + H / 2 };
  const cb = { x: b.x + W / 2, y: b.y + H / 2 };
  const dx = cb.x - ca.x;
  const dy = cb.y - ca.y;

  let p0: Placed, p1: Placed, p2: Placed, p3: Placed;
  if (Math.abs(dx) / W >= Math.abs(dy) / H) {
    const s = dx >= 0 ? 1 : -1;
    p0 = { x: ca.x + (s * W) / 2, y: ca.y + shift };
    p3 = { x: cb.x - (s * W) / 2, y: cb.y + shift };
    const k = Math.max(50, Math.abs(p3.x - p0.x) / 2);
    p1 = { x: p0.x + s * k, y: p0.y };
    p2 = { x: p3.x - s * k, y: p3.y };
  } else {
    const s = dy >= 0 ? 1 : -1;
    p0 = { x: ca.x + shift, y: ca.y + (s * H) / 2 };
    p3 = { x: cb.x + shift, y: cb.y - (s * H) / 2 };
    const k = Math.max(50, Math.abs(p3.y - p0.y) / 2);
    p1 = { x: p0.x, y: p0.y + s * k };
    p2 = { x: p3.x, y: p3.y - s * k };
  }
  return { d: `M${p0.x} ${p0.y} C${p1.x} ${p1.y} ${p2.x} ${p2.y} ${p3.x} ${p3.y}`, mid: cubicMid(p0, p1, p2, p3) };
}

export function ArcOverviewGraph({
  arcs,
  arcLinks,
  draftArcs = [],
  draftLinks = [],
  layers,
  vertical,
  linkType,
  linkMode,
  linkFromRef = null,
  selectedDraftLinkId = null,
  focusDraftArcId = null,
  selection,
  onArcClick,
  onDraftArcClick,
  onDraftArcOpenChapters,
  onLinkClick,
  onDraftLinkClick,
  onCreateArc,
  onCreateDraftArc,
  onBackgroundClick,
  onCommitPositions,
  onCommitDraftArcPosition,
  localPositions,
  onCommitLocalPosition,
  onCreateLink,
  onCreateDraftLink,
}: Props) {
  const showOfficial = layers?.showOfficialArcs ?? true;
  const showDraftArcs = layers?.showDraftArcs ?? true;
  const showDraftLinks = (layers?.showDraftLinks ?? true) && showDraftArcs;

  const visibleArcs = useMemo(() => (showOfficial ? arcs : []), [arcs, showOfficial]);
  const visibleDraftArcs = useMemo(() => (showDraftArcs ? draftArcs : []), [draftArcs, showDraftArcs]);
  const visibleDraftLinks = useMemo(() => (showDraftLinks ? draftLinks : []), [draftLinks, showDraftLinks]);

  // Placement de référence : calculé sur TOUS les arcs officiels, même masqués, pour que le plan brouillon
  // et la vue gardent exactement la même place quand on filtre l’affichage.
  const allOfficialPositions = useMemo(() => {
    const auto = effectivePositions(arcs, arcLinks, vertical);
    if (!vertical || !localPositions) return auto;
    const next = new Map(auto);
    for (const id of auto.keys()) {
      const local = localPositions[`arc:${id}`];
      if (local) next.set(id, local);
    }
    return next;
  }, [arcs, arcLinks, vertical, localPositions]);

  const basePositions = useMemo(
    () => (showOfficial ? allOfficialPositions : new Map<number, Placed>()),
    [allOfficialPositions, showOfficial],
  );

  const [live, setLive] = useState<{ kind: 'official' | 'draft'; id: number; x: number; y: number } | null>(null);
  const [linkDrag, setLinkDrag] = useState<{
    fromId: number;
    fromType: 'official' | 'draft';
    x: number;
    y: number;
  } | null>(null);

  const dragRef = useRef<{
    kind: 'official' | 'draft';
    id: number;
    pointerId: number;
    startX: number;
    startY: number;
    offX: number;
    offY: number;
    moved: boolean;
    threshold: number;
  } | null>(null);

  const linkRef = useRef<{ fromId: number; fromType: 'official' | 'draft'; pointerId: number } | null>(null);
  const suppressClick = useRef(false);

  const positions = useMemo(() => {
    if (!live || live.kind !== 'official') return basePositions;
    const next = new Map(basePositions);
    next.set(live.id, { x: live.x, y: live.y });
    return next;
  }, [basePositions, live]);

  const draftPlaneShift = useMemo(() => {
    const allOfficial = [...allOfficialPositions.values()];
    if (allOfficial.length === 0) return { x: 0, y: 0 };
    const maxY = Math.max(...allOfficial.map((p) => p.y));
    // Mobile : tout en une seule colonne, le plan brouillon sous le plan officiel (et sa tuile « nouvel arc »).
    if (vertical) return { x: 0, y: maxY + H + GAP_ROW + PH_H + 70 };
    return { x: 0, y: maxY + H + 150 };
  }, [allOfficialPositions, vertical]);

  // Sur mobile (vertical), les positions manuelles enregistrées depuis un grand écran sont ignorées :
  // elles décrivent une grille large qui n’a aucun sens dans une seule colonne.
  const draftPositionsAll = useMemo(() => {
    const map = new Map<number, Placed>();
    draftArcs.forEach((dArc, idx) => {
      const local = vertical ? localPositions?.[`darc:${dArc.id}`] : undefined;
      if (local) {
        map.set(dArc.id, local);
        return;
      }
      const hasManual = !vertical && typeof dArc.x === 'number' && typeof dArc.y === 'number';
      if (hasManual) {
        map.set(dArc.id, { x: dArc.x as number, y: dArc.y as number });
        return;
      }
      const rawX = vertical ? 0 : idx * (W + GAP_X);
      const rawY = vertical ? idx * (H + GAP_ROW) : 0;
      map.set(dArc.id, { x: rawX + draftPlaneShift.x, y: rawY + draftPlaneShift.y });
    });
    return map;
  }, [draftArcs, draftPlaneShift, vertical, localPositions]);

  const draftPositions = useMemo(() => {
    const map = new Map<number, Placed>();
    for (const dArc of visibleDraftArcs) {
      const p = draftPositionsAll.get(dArc.id);
      if (!p) continue;
      map.set(dArc.id, live && live.kind === 'draft' && live.id === dArc.id ? { x: live.x, y: live.y } : p);
    }
    return map;
  }, [visibleDraftArcs, draftPositionsAll, live]);

  const draftPlaceholder = useMemo<Placed>(() => {
    const all = [...draftPositionsAll.values()];
    if (all.length === 0) {
      return { x: draftPlaneShift.x, y: draftPlaneShift.y };
    }
    const right = Math.max(...all.map((p) => p.x));
    const top = Math.min(...all.map((p) => p.y));
    return vertical
      ? { x: draftPlaneShift.x, y: Math.max(...all.map((p) => p.y)) + H + GAP_ROW }
      : { x: right + W + GAP_X, y: top + (H - PH_H) / 2 };
  }, [draftPositionsAll, draftPlaneShift, vertical]);

  const nodeAt = (
    x: number,
    y: number,
    exceptId: number,
    exceptType: 'official' | 'draft',
  ): { id: number; type: 'official' | 'draft' } | null => {
    for (const [id, p] of positions) {
      if (!(exceptType === 'official' && id === exceptId) && x >= p.x && x <= p.x + W && y >= p.y && y <= p.y + H) {
        return { id, type: 'official' };
      }
    }
    for (const [id, p] of draftPositions) {
      if (!(exceptType === 'draft' && id === exceptId) && x >= p.x && x <= p.x + W && y >= p.y && y <= p.y + H) {
        return { id, type: 'draft' };
      }
    }
    return null;
  };

  const { base, placeholder } = useMemo(() => {
    const officialRects = [...allOfficialPositions.values()].map((p) => ({ ...p, w: W, h: H }));
    const draftRects = [...draftPositionsAll.values()].map((p) => ({ ...p, w: W, h: H }));
    const all = [...allOfficialPositions.values()];
    const right = all.length ? Math.max(...all.map((p) => p.x)) : 0;
    const bottom = all.length ? Math.max(...all.map((p) => p.y)) : 0;
    const top = all.length ? Math.min(...all.map((p) => p.y)) : 0;
    const ph: Placed = vertical
      ? { x: all.length ? Math.min(...all.map((p) => p.x)) : 0, y: bottom + H + GAP_ROW }
      : { x: right + W + GAP_X, y: top + (H - PH_H) / 2 };

    const rects = [
      ...officialRects,
      ...draftRects,
      { ...ph, w: W, h: PH_H },
      ...(onCreateDraftArc ? [{ ...draftPlaceholder, w: W, h: PH_H }] : []),
    ];

    if (rects.length === 0) {
      return {
        base: { x: -120, y: -120, w: 640, h: 360 },
        placeholder: { x: 0, y: 0 },
      };
    }
    const pad = vertical ? 50 : 170;
    const minX = Math.min(...rects.map((r) => r.x)) - pad;
    const maxX = Math.max(...rects.map((r) => r.x + r.w)) + pad;
    const minY = Math.min(...rects.map((r) => r.y)) - pad;
    const maxY = Math.max(...rects.map((r) => r.y + r.h)) + pad;
    const full: Box = { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
    const cropped: Box = vertical
      ? { ...full, h: Math.min(full.h, full.w * 2.3) }
      : { ...full, w: Math.min(full.w, full.h * 2.9) };
    return { base: cropped, placeholder: ph };
  }, [allOfficialPositions, draftPositionsAll, draftPlaceholder, vertical, onCreateDraftArc]);

  const edges = useMemo(() => {
    if (!showOfficial) return [];
    const arcById = new Map(visibleArcs.map((a) => [a.id, a] as const));
    const perPair = new Map<string, number>();
    const totals = new Map<string, number>();
    const key = (l: ArcLink) => `${Math.min(l.fromArcId, l.toArcId)}-${Math.max(l.fromArcId, l.toArcId)}`;
    for (const link of arcLinks) totals.set(key(link), (totals.get(key(link)) ?? 0) + 1);

    return arcLinks.flatMap((link) => {
      const from = arcById.get(link.fromArcId);
      const to = arcById.get(link.toArcId);
      const a = positions.get(link.fromArcId);
      const b = positions.get(link.toArcId);
      if (!from || !to || !a || !b) return [];
      const k = key(link);
      const index = perPair.get(k) ?? 0;
      perPair.set(k, index + 1);
      const shift = (index - ((totals.get(k) ?? 1) - 1) / 2) * 18;
      return [{ link, from, to, ...route(a, b, shift) }];
    });
  }, [visibleArcs, arcLinks, positions, showOfficial]);

  const onKey = (event: KeyboardEvent, action: () => void) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      action();
    }
  };

  const getPosForRef = (ref: { id: number; type: 'official' | 'draft' }): Placed | undefined =>
    ref.type === 'official' ? positions.get(ref.id) : draftPositions.get(ref.id);

  const getColorForRef = (ref: { id: number; type: 'official' | 'draft' }): string =>
    ref.type === 'official'
      ? visibleArcs.find((a) => a.id === ref.id)?.color ?? '#d97706'
      : visibleDraftArcs.find((a) => a.id === ref.id)?.color ?? '#94a3b8';

  return (
    <GraphCanvas
      key={`overview-${vertical ? 'v' : 'h'}-${arcs.length}-${draftArcs.length}`}
      base={base}
      ariaLabel="Arcs narratifs du roman et leurs relations"
      onBackgroundClick={onBackgroundClick}
    >
      {({ wasDrag, toGraph }) => {
        const startDrag = (
          event: ReactPointerEvent<SVGGElement>,
          kind: 'official' | 'draft',
          id: number,
          pos: Placed,
        ) => {
          // Mobile : on ne déplace que si un stockage local est fourni (jamais les positions partagées du serveur).
          if (linkMode || (vertical && !onCommitLocalPosition)) return;
          event.stopPropagation();
          event.currentTarget.setPointerCapture(event.pointerId);
          const p = toGraph(event.clientX, event.clientY);
          dragRef.current = {
            kind,
            id,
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

        const moveDrag = (event: ReactPointerEvent<SVGGElement>) => {
          const d = dragRef.current;
          if (!d || d.pointerId !== event.pointerId) return;
          if (!d.moved && Math.hypot(event.clientX - d.startX, event.clientY - d.startY) < d.threshold) return;
          d.moved = true;
          const p = toGraph(event.clientX, event.clientY);
          setLive({ kind: d.kind, id: d.id, x: snap(p.x - d.offX), y: snap(p.y - d.offY) });
        };

        const endDrag = (event: ReactPointerEvent<SVGGElement>) => {
          const d = dragRef.current;
          if (!d || d.pointerId !== event.pointerId) return;
          dragRef.current = null;
          if (!d.moved) return;

          suppressClick.current = true;
          const p = toGraph(event.clientX, event.clientY);
          const nextPos = { x: snap(p.x - d.offX), y: snap(p.y - d.offY) };

          if (vertical && onCommitLocalPosition) {
            onCommitLocalPosition(`${d.kind === 'official' ? 'arc' : 'darc'}:${d.id}`, nextPos);
            setLive(null);
            return;
          }

          if (d.kind === 'official') {
            const snapshot: Record<number, { x: number; y: number }> = {};
            for (const [id, pos] of positions) snapshot[id] = { x: pos.x, y: pos.y };
            snapshot[d.id] = nextPos;
            void Promise.resolve(onCommitPositions(snapshot)).finally(() => setLive(null));
          } else {
            void Promise.resolve(onCommitDraftArcPosition?.(d.id, nextPos)).finally(() => setLive(null));
          }
        };

        const startLink = (
          event: ReactPointerEvent<SVGGElement>,
          fromId: number,
          fromType: 'official' | 'draft',
        ) => {
          event.stopPropagation();
          event.currentTarget.setPointerCapture(event.pointerId);
          const p = toGraph(event.clientX, event.clientY);
          linkRef.current = { fromId, fromType, pointerId: event.pointerId };
          setLinkDrag({ fromId, fromType, x: p.x, y: p.y });
        };

        const moveLink = (event: ReactPointerEvent<SVGGElement>) => {
          const l = linkRef.current;
          if (!l || l.pointerId !== event.pointerId) return;
          const p = toGraph(event.clientX, event.clientY);
          setLinkDrag({ fromId: l.fromId, fromType: l.fromType, x: p.x, y: p.y });
        };

        const endLink = (event: ReactPointerEvent<SVGGElement>) => {
          const l = linkRef.current;
          if (!l || l.pointerId !== event.pointerId) return;
          linkRef.current = null;
          const p = toGraph(event.clientX, event.clientY);
          const target = nodeAt(p.x, p.y, l.fromId, l.fromType);
          setLinkDrag(null);
          if (!target) return;
          if (l.fromType === 'official' && target.type === 'official') {
            onCreateLink(l.fromId, target.id);
          } else {
            onCreateDraftLink?.(
              { id: l.fromId, type: l.fromType },
              { id: target.id, type: target.type },
            );
          }
        };

        const hoverTarget = linkDrag
          ? nodeAt(linkDrag.x, linkDrag.y, linkDrag.fromId, linkDrag.fromType)
          : null;
        const dragFromPos = linkDrag
          ? getPosForRef({ id: linkDrag.fromId, type: linkDrag.fromType })
          : undefined;
        const meta = ARC_LINK_TYPES[linkType];

        return (
          <>
            <defs>
              {visibleArcs.map((arc) => (
                <marker key={arc.id} id={`arrow-${arc.id}`} viewBox="0 0 14 14" refX={12} refY={7} markerWidth={14} markerHeight={14} markerUnits="userSpaceOnUse" orient="auto">
                  <path d="M1 1L13 7L1 13z" fill={arc.color} />
                </marker>
              ))}
              {visibleDraftArcs.map((arc) => (
                <marker key={`d-${arc.id}`} id={`draft-arrow-${arc.id}`} viewBox="0 0 14 14" refX={12} refY={7} markerWidth={14} markerHeight={14} markerUnits="userSpaceOnUse" orient="auto">
                  <path d="M1 1L13 7L1 13z" fill={arc.color || '#94a3b8'} />
                </marker>
              ))}
            </defs>

            {/* Relations officielles */}
            {edges.map(({ link, from, d, mid }) => {
              const selected = selection?.type === 'arcLink' && selection.id === link.id;
              const text = link.label || ARC_LINK_TYPES[link.type].short;
              const labelWidth = Math.min(text.length, 26) * 6.6 + 18;
              const directional = link.type === 'then' || link.type === 'past';
              const width = selected ? 5 : 3;

              return (
                <g key={link.id}>
                  {link.type === 'parallel' ? (
                    <>
                      <path d={d} fill="none" stroke={from.color} strokeWidth={width + 5} strokeLinecap="round" />
                      <path d={d} fill="none" stroke="#1c1411" strokeWidth={Math.max(2, width - 1)} strokeLinecap="round" />
                    </>
                  ) : (
                    <path
                      d={d}
                      fill="none"
                      stroke={from.color}
                      strokeWidth={link.type === 'related' ? width - 1 : width}
                      strokeLinecap="round"
                      strokeDasharray={link.type === 'past' ? '1 9' : link.type === 'related' ? '10 6' : undefined}
                      markerEnd={directional ? `url(#arrow-${from.id})` : undefined}
                      opacity={0.92}
                    />
                  )}
                  <path d={d} fill="none" stroke="transparent" strokeWidth={18} className="cursor-pointer" onClick={() => { if (!wasDrag()) onLinkClick(link.id); }}>
                    <title>{`${ARC_LINK_TYPES[link.type].label}${link.label ? ` : ${link.label}` : ''}`}</title>
                  </path>
                  <g transform={`translate(${mid.x} ${mid.y})`} className="pointer-events-none">
                    <rect x={-labelWidth / 2} y={-11} width={labelWidth} height={22} rx={11} fill="#1c1411" stroke={from.color} strokeWidth={1.5} />
                    <text y={4} textAnchor="middle" className="fill-amber-100 text-[11px]">
                      {shorten(text, 26)}
                    </text>
                  </g>
                </g>
              );
            })}

            {/* Relations brouillons */}
            {visibleDraftLinks.map((dLink) => {
              const a = getPosForRef({ id: dLink.fromArcId, type: dLink.fromArcType });
              const b = getPosForRef({ id: dLink.toArcId, type: dLink.toArcType });
              if (!a || !b) return null;
              const { d, mid } = route(a, b, 0);
              const color = getColorForRef({ id: dLink.fromArcId, type: dLink.fromArcType });
              const selected = selectedDraftLinkId === dLink.id;
              const text = dLink.label || ARC_LINK_TYPES[dLink.type].short;
              const labelWidth = Math.min(text.length, 26) * 6.6 + 18;
              const directional = dLink.type === 'then' || dLink.type === 'past';

              return (
                <g key={`draft-link-${dLink.id}`} opacity={0.9}>
                  <path
                    d={d}
                    fill="none"
                    stroke={color}
                    strokeWidth={selected ? 4.5 : 2.5}
                    strokeDasharray="6 5"
                    markerEnd={directional ? `url(#draft-arrow-${dLink.fromArcId})` : undefined}
                  />
                  <path
                    d={d}
                    fill="none"
                    stroke="transparent"
                    strokeWidth={18}
                    className="cursor-pointer"
                    onClick={() => {
                      if (!wasDrag()) onDraftLinkClick?.(dLink.id);
                    }}
                  >
                    <title>{`Brouillon · ${ARC_LINK_TYPES[dLink.type].label}${dLink.label ? ` : ${dLink.label}` : ''}`}</title>
                  </path>
                  <g transform={`translate(${mid.x} ${mid.y})`} className="pointer-events-none">
                    <rect
                      x={-labelWidth / 2}
                      y={-11}
                      width={labelWidth}
                      height={22}
                      rx={11}
                      fill="#0f172a"
                      stroke={selected ? '#fcd34d' : '#94a3b8'}
                      strokeDasharray="3 2"
                      strokeWidth={1.3}
                    />
                    <text y={4} textAnchor="middle" className="fill-slate-200 text-[11px]">
                      {shorten(text, 26)}
                    </text>
                  </g>
                </g>
              );
            })}

            {/* Relation en cours de tracé */}
            {linkDrag && dragFromPos && (
              <path
                d={`M${dragFromPos.x + W} ${dragFromPos.y + H / 2} L${linkDrag.x} ${linkDrag.y}`}
                fill="none"
                stroke={getColorForRef({ id: linkDrag.fromId, type: linkDrag.fromType })}
                strokeWidth={3}
                strokeDasharray="6 6"
                className="pointer-events-none"
              />
            )}

            {/* Cartes d'arcs officiels */}
            {visibleArcs.map((arc) => {
              const pos = positions.get(arc.id);
              if (!pos) return null;
              const isFrom = linkFromRef?.kind === 'official' && linkFromRef.id === arc.id;
              const isTarget = hoverTarget?.type === 'official' && hoverTarget.id === arc.id;
              const isLive = live?.kind === 'official' && live.id === arc.id;
              const synopsis = wrapText(arc.synopsis, 33, 3);
              const count = arc.chapterIds.length;

              return (
                <g
                  key={arc.id}
                  transform={`translate(${pos.x} ${pos.y})`}
                  role="button"
                  tabIndex={0}
                  aria-label={`Arc ${arc.name} : ${count} chapitre${count > 1 ? 's' : ''}. ${linkMode ? 'Relier cet arc' : 'Voir les chapitres'}`}
                  className={`group outline-none ${linkMode ? 'cursor-crosshair' : isLive ? 'cursor-grabbing' : 'cursor-grab'}`}
                  style={{ touchAction: 'none' }}
                  onPointerDown={(e) => startDrag(e, 'official', arc.id, pos)}
                  onPointerMove={moveDrag}
                  onPointerUp={endDrag}
                  onPointerCancel={endDrag}
                  onClick={() => {
                    if (suppressClick.current) {
                      suppressClick.current = false;
                      return;
                    }
                    onArcClick(arc.id);
                  }}
                  onKeyDown={(event) => onKey(event, () => onArcClick(arc.id))}
                >
                  <title>{arc.name}</title>
                  {(isFrom || isTarget) && (
                    <rect x={-8} y={-8} width={W + 16} height={H + 16} rx={22} fill="none" stroke={arc.color} strokeWidth={2.5} className={isFrom ? 'animate-pulse' : ''} />
                  )}
                  <rect
                    width={W}
                    height={H}
                    rx={16}
                    fill="#231915"
                    stroke={arc.color}
                    strokeWidth={isFrom || isLive ? 3.5 : 2}
                    className="transition-colors group-hover:fill-[#2d211b]"
                    style={isLive ? { filter: 'drop-shadow(0 10px 18px rgba(0,0,0,0.55))' } : undefined}
                  />
                  <rect x={0} y={16} width={6} height={H - 32} rx={3} fill={arc.color} />

                  <text x={22} y={30} className="fill-amber-100 font-display text-[16px] font-bold">
                    {shorten(arc.name, 24)}
                  </text>
                  {synopsis.length > 0 ? (
                    synopsis.map((line, i) => (
                      <text key={i} x={22} y={54 + i * 17} className="fill-amber-200/80 text-[12.5px]">
                        {line}
                      </text>
                    ))
                  ) : (
                    <text x={22} y={54} className="fill-amber-200/35 text-[12.5px] italic">
                      Pas encore de synopsis…
                    </text>
                  )}
                  <text x={22} y={H - 16} className="fill-amber-300/70 text-[11px] uppercase tracking-wider">
                    {count} chapitre{count > 1 ? 's' : ''}
                  </text>

                  <g
                    transform={`translate(${W} ${H / 2})`}
                    role="img"
                    aria-label={`Glisser vers un autre arc pour les relier (${meta.label})`}
                    className="cursor-crosshair"
                    style={{ touchAction: 'none' }}
                    onPointerDown={(e) => startLink(e, arc.id, 'official')}
                    onPointerMove={moveLink}
                    onPointerUp={endLink}
                    onPointerCancel={endLink}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <title>Glisser vers un autre arc pour les relier ({meta.label})</title>
                    <circle r={16} fill="transparent" />
                    <circle r={10} fill={arc.color} stroke="#1c1411" strokeWidth={3} />
                    <path d="M-4 0H4M1.5 -3L4.5 0L1.5 3" stroke="#1c1411" strokeWidth={2} strokeLinecap="round" fill="none" />
                  </g>
                </g>
              );
            })}

            {/* Placeholder officiel */}
            {showOfficial && (
              <g
                transform={`translate(${placeholder.x} ${placeholder.y})`}
                role="button"
                tabIndex={0}
                aria-label="Créer un nouvel arc"
                className="cursor-pointer outline-none"
                onClick={() => {
                  if (!wasDrag()) onCreateArc();
                }}
                onKeyDown={(event) => onKey(event, onCreateArc)}
              >
                <rect width={W} height={PH_H} rx={16} fill="#1c1411" stroke="#d97706" strokeWidth={2} strokeDasharray="8 8" opacity={0.7} />
                <path d={`M${W / 2 - 14} ${PH_H / 2 - 8}h28M${W / 2} ${PH_H / 2 - 22}v28`} stroke="#d97706" strokeWidth={3.5} strokeLinecap="round" />
                <text x={W / 2} y={PH_H - 18} textAnchor="middle" className="fill-amber-300/80 text-[13px] font-semibold">
                  Nouvel arc
                </text>
              </g>
            )}

            {/* Plan brouillon */}
            {(showDraftArcs || visibleDraftArcs.length > 0) && (
              <g aria-label="Plan brouillon">
                {showOfficial && (
                  <line
                    x1={draftPlaneShift.x - 100}
                    y1={draftPlaneShift.y - 46}
                    x2={draftPlaneShift.x + Math.max(600, (visibleDraftArcs.length + 1) * (W + GAP_X))}
                    y2={draftPlaneShift.y - 46}
                    stroke="#94a3b8"
                    strokeWidth={1.5}
                    strokeDasharray="6 6"
                    opacity={0.45}
                  />
                )}
                <text
                  x={draftPlaneShift.x - 90}
                  y={draftPlaneShift.y - 56}
                  className="fill-slate-300/75 font-mono text-[11px] uppercase tracking-widest"
                >
                  Plan brouillon
                </text>

                {visibleDraftArcs.map((dArc) => {
                  const pos = draftPositions.get(dArc.id);
                  if (!pos) return null;
                  const isFrom = linkFromRef?.kind === 'draft' && linkFromRef.id === dArc.id;
                  const isTarget = hoverTarget?.type === 'draft' && hoverTarget.id === dArc.id;
                  const isLive = live?.kind === 'draft' && live.id === dArc.id;
                  const isFocused = focusDraftArcId === dArc.id;
                  const synopsis = wrapText(dArc.synopsis ?? '', 33, 3);
                  const strokeColor = dArc.color || '#94a3b8';

                  return (
                    <g
                      key={`draft-arc-${dArc.id}`}
                      transform={`translate(${pos.x} ${pos.y})`}
                      role="button"
                      tabIndex={0}
                      aria-label={`Brouillon d’arc ${dArc.name} : cliquer pour voir ses éléments, glisser pour déplacer`}
                      className={`group outline-none ${linkMode ? 'cursor-crosshair' : isLive ? 'cursor-grabbing' : 'cursor-grab'}`}
                      style={{ touchAction: 'none' }}
                      onPointerDown={(e) => startDrag(e, 'draft', dArc.id, pos)}
                      onPointerMove={moveDrag}
                      onPointerUp={endDrag}
                      onPointerCancel={endDrag}
                      onClick={() => {
                        if (suppressClick.current) {
                          suppressClick.current = false;
                          return;
                        }
                        if (linkMode) {
                          onDraftArcClick?.(dArc.id);
                        } else {
                          onDraftArcOpenChapters?.(dArc.id);
                        }
                      }}
                      onKeyDown={(event) =>
                        onKey(event, () =>
                          linkMode ? onDraftArcClick?.(dArc.id) : onDraftArcOpenChapters?.(dArc.id),
                        )
                      }
                    >
                      <title>{`${dArc.name} (brouillon)`}</title>
                      {(isFrom || isTarget || isFocused) && (
                        <rect
                          x={-8}
                          y={-8}
                          width={W + 16}
                          height={H + 16}
                          rx={22}
                          fill="none"
                          stroke={isFocused ? '#fcd34d' : strokeColor}
                          strokeWidth={2.5}
                          strokeDasharray="5 4"
                          className={isFrom ? 'animate-pulse' : ''}
                        />
                      )}
                      <rect
                        width={W}
                        height={H}
                        rx={16}
                        fill="#0f172a"
                        stroke={strokeColor}
                        strokeWidth={isFrom || isLive ? 3.5 : 2}
                        strokeDasharray="7 5"
                        opacity={0.94}
                        className="transition-colors group-hover:fill-[#1e293b]"
                        style={isLive ? { filter: 'drop-shadow(0 10px 18px rgba(0,0,0,0.55))' } : undefined}
                      />
                      <text x={22} y={22} className="fill-slate-400 font-mono text-[9px] uppercase tracking-widest">
                        Brouillon · cliquer pour ouvrir
                      </text>
                      <text x={22} y={42} className="fill-slate-100 font-display text-[15px] font-bold">
                        {shorten(dArc.name || 'Arc provisoire', 24)}
                      </text>
                      {synopsis.length > 0 ? (
                        synopsis.map((line, i) => (
                          <text key={i} x={22} y={64 + i * 16} className="fill-slate-300/80 text-[12px]">
                            {line}
                          </text>
                        ))
                      ) : (
                        <text x={22} y={64} className="fill-slate-400/60 text-[12px] italic">
                          Synopsis provisoire…
                        </text>
                      )}
                      <text
                        x={22}
                        y={H - 14}
                        className="cursor-pointer fill-slate-300/80 text-[10.5px] underline"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDraftArcClick?.(dArc.id);
                        }}
                      >
                        Modifier le brouillon
                      </text>

                      <g
                        transform={`translate(${W} ${H / 2})`}
                        role="img"
                        aria-label={`Glisser vers un autre arc pour les relier (${meta.label})`}
                        className="cursor-crosshair"
                        style={{ touchAction: 'none' }}
                        onPointerDown={(e) => startLink(e, dArc.id, 'draft')}
                        onPointerMove={moveLink}
                        onPointerUp={endLink}
                        onPointerCancel={endLink}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <title>Glisser vers un autre arc pour les relier ({meta.label})</title>
                        <circle r={16} fill="transparent" />
                        <circle r={10} fill={strokeColor} stroke="#0f172a" strokeWidth={3} />
                        <path d="M-4 0H4M1.5 -3L4.5 0L1.5 3" stroke="#0f172a" strokeWidth={2} strokeLinecap="round" fill="none" />
                      </g>
                    </g>
                  );
                })}

                {/* Placeholder brouillon */}
                {showDraftArcs && onCreateDraftArc && (
                  <g
                    transform={`translate(${draftPlaceholder.x} ${draftPlaceholder.y})`}
                    role="button"
                    tabIndex={0}
                    aria-label="Créer un brouillon d’arc"
                    className="cursor-pointer outline-none"
                    onClick={() => {
                      if (!wasDrag()) onCreateDraftArc();
                    }}
                    onKeyDown={(event) => onKey(event, onCreateDraftArc)}
                  >
                    <rect
                      width={W}
                      height={PH_H}
                      rx={16}
                      fill="#0f172a"
                      stroke="#94a3b8"
                      strokeWidth={2}
                      strokeDasharray="7 6"
                      opacity={0.8}
                    />
                    <path
                      d={`M${W / 2 - 14} ${PH_H / 2 - 8}h28M${W / 2} ${PH_H / 2 - 22}v28`}
                      stroke="#94a3b8"
                      strokeWidth={3.5}
                      strokeLinecap="round"
                    />
                    <text
                      x={W / 2}
                      y={PH_H - 18}
                      textAnchor="middle"
                      className="fill-slate-300/85 text-[13px] font-semibold"
                    >
                      Nouveau brouillon
                    </text>
                  </g>
                )}
              </g>
            )}
          </>
        );
      }}
    </GraphCanvas>
  );
}