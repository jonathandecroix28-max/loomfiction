import { useMemo } from 'react';
import type { KeyboardEvent } from 'react';
import type { Arc, ArcLink, GraphSelection } from '../../../types/arc';
import { GraphCanvas, type Box } from '../../../components/graph/GraphCanvas';
import { shorten, wrapText } from '../utils/svgText';

interface Props {
  arcs: Arc[];
  arcLinks: ArcLink[];
  /** Mobile : les arcs s'empilent de haut en bas au lieu de s'étendre de gauche à droite. */
  vertical: boolean;
  /** Mode « relier » : un clic sélectionne un arc de départ puis un arc d'arrivée. */
  linkMode: boolean;
  linkFromId: number | null;
  selection: GraphSelection | null;
  onArcClick: (arcId: number) => void;
  onLinkClick: (linkId: number) => void;
  onCreateArc: () => void;
  onBackgroundClick: () => void;
}

const W = 250;
const H = 136;
const PH_H = 100;
const GAP_X = 120;
const GAP_Y = 46;
const GAP_ROW = 78;

interface Placed {
  x: number;
  y: number;
}

interface Edge {
  link: ArcLink;
  from: Arc;
  to: Arc;
  d: string;
  mid: Placed;
}

/** Profondeur de chaque arc dans le récit : un arc vient après ceux qui le déclenchent. */
function layersOf(arcs: Arc[], links: ArcLink[]): Map<number, number> {
  const ids = new Set(arcs.map((a) => a.id));
  const preds = new Map<number, number[]>(arcs.map((a) => [a.id, []]));
  for (const link of links) {
    if (ids.has(link.fromArcId) && ids.has(link.toArcId) && link.fromArcId !== link.toArcId) {
      preds.get(link.toArcId)?.push(link.fromArcId);
    }
  }

  const memo = new Map<number, number>();
  const visiting = new Set<number>();
  const depth = (id: number): number => {
    const known = memo.get(id);
    if (known !== undefined) return known;
    if (visiting.has(id)) return 0; // cycle : on ignore le lien de retour
    visiting.add(id);
    let d = 0;
    for (const p of preds.get(id) ?? []) d = Math.max(d, depth(p) + 1);
    visiting.delete(id);
    memo.set(id, d);
    return d;
  };
  arcs.forEach((a) => depth(a.id));
  return memo;
}

const cubicMid = (p0: Placed, p1: Placed, p2: Placed, p3: Placed): Placed => ({
  x: (p0.x + 3 * p1.x + 3 * p2.x + p3.x) / 8,
  y: (p0.y + 3 * p1.y + 3 * p2.y + p3.y) / 8,
});

function computeLayout(arcs: Arc[], links: ArcLink[], vertical: boolean) {
  const layers = layersOf(arcs, links);
  const byLayer = new Map<number, Arc[]>();
  for (const arc of arcs) {
    const layer = layers.get(arc.id) ?? 0;
    byLayer.set(layer, [...(byLayer.get(layer) ?? []), arc]);
  }

  // Une colonne par couche ; une couche trop remplie est coupée en plusieurs colonnes.
  const perColumn = vertical ? 1 : 4;
  const columns: Arc[][] = [];
  for (const layer of [...byLayer.keys()].sort((a, b) => a - b)) {
    const list = byLayer.get(layer) ?? [];
    for (let i = 0; i < list.length; i += perColumn) columns.push(list.slice(i, i + perColumn));
  }

  const nodes = new Map<number, Placed>();
  const tallest = Math.max(1, ...columns.map((c) => c.length));
  const maxHeight = tallest * H + (tallest - 1) * GAP_Y;

  columns.forEach((column, ci) => {
    if (vertical) {
      nodes.set(column[0].id, { x: 0, y: ci * (H + GAP_ROW) });
      return;
    }
    const colHeight = column.length * H + (column.length - 1) * GAP_Y;
    const top = (maxHeight - colHeight) / 2;
    column.forEach((arc, row) => nodes.set(arc.id, { x: ci * (W + GAP_X), y: top + row * (H + GAP_Y) }));
  });

  const placeholder: Placed = vertical
    ? { x: 0, y: columns.length * (H + GAP_ROW) }
    : { x: columns.length * (W + GAP_X), y: (maxHeight - PH_H) / 2 };

  const edges: Edge[] = [];
  const arcById = new Map(arcs.map((a) => [a.id, a] as const));
  links.forEach((link, index) => {
    const from = arcById.get(link.fromArcId);
    const to = arcById.get(link.toArcId);
    const a = nodes.get(link.fromArcId);
    const b = nodes.get(link.toArcId);
    if (!from || !to || !a || !b) return;

    let p0: Placed, p1: Placed, p2: Placed, p3: Placed;
    if (!vertical) {
      if (b.x > a.x) {
        p0 = { x: a.x + W, y: a.y + H / 2 };
        p3 = { x: b.x, y: b.y + H / 2 };
        const dx = Math.max(60, (p3.x - p0.x) / 2);
        p1 = { x: p0.x + dx, y: p0.y };
        p2 = { x: p3.x - dx, y: p3.y };
      } else {
        // Retour en arrière (ou même colonne) : on passe par le dessus.
        const top = Math.min(a.y, b.y) - 110 - (index % 3) * 18;
        p0 = { x: a.x + W / 2, y: a.y };
        p3 = { x: b.x + W / 2, y: b.y };
        p1 = { x: p0.x, y: top };
        p2 = { x: p3.x, y: top };
      }
    } else if (b.y > a.y) {
      p0 = { x: a.x + W / 2, y: a.y + H };
      p3 = { x: b.x + W / 2, y: b.y };
      const skipped = Math.round((b.y - a.y) / (H + GAP_ROW)) > 1;
      const bulge = skipped ? W * 0.75 + (index % 3) * 16 : 0;
      p1 = { x: p0.x + bulge, y: p0.y + 70 };
      p2 = { x: p3.x + bulge, y: p3.y - 70 };
    } else {
      p0 = { x: a.x + W, y: a.y + H / 2 };
      p3 = { x: b.x + W, y: b.y + H / 2 };
      p1 = { x: p0.x + 150, y: p0.y };
      p2 = { x: p3.x + 150, y: p3.y };
    }

    edges.push({
      link,
      from,
      to,
      d: `M${p0.x} ${p0.y} C${p1.x} ${p1.y} ${p2.x} ${p2.y} ${p3.x} ${p3.y}`,
      mid: cubicMid(p0, p1, p2, p3),
    });
  });

  const rects = [
    ...[...nodes.values()].map((n) => ({ ...n, w: W, h: H })),
    { ...placeholder, w: W, h: PH_H },
  ];
  const pad = 170;
  const minX = Math.min(...rects.map((r) => r.x)) - pad;
  const maxX = Math.max(...rects.map((r) => r.x + r.w)) + pad;
  const minY = Math.min(...rects.map((r) => r.y)) - pad;
  const maxY = Math.max(...rects.map((r) => r.y + r.h)) + pad;
  const full: Box = { x: minX, y: minY, w: maxX - minX, h: maxY - minY };

  const base: Box = vertical
    ? { ...full, h: Math.min(full.h, full.w * 2.1) }
    : { ...full, w: Math.min(full.w, full.h * 2.6) };

  return { nodes, placeholder, edges, base };
}

/** Vue d'ensemble : chaque arc est une carte avec son mini synopsis, reliée aux arcs qu'elle déclenche ou croise. */
export function ArcOverviewGraph({
  arcs,
  arcLinks,
  vertical,
  linkMode,
  linkFromId,
  selection,
  onArcClick,
  onLinkClick,
  onCreateArc,
  onBackgroundClick,
}: Props) {
  const layout = useMemo(() => computeLayout(arcs, arcLinks, vertical), [arcs, arcLinks, vertical]);
  const onKey = (event: KeyboardEvent, action: () => void) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      action();
    }
  };

  return (
    <GraphCanvas
      key={`overview-${vertical ? 'v' : 'h'}-${Math.round(layout.base.w)}x${Math.round(layout.base.h)}`}
      base={layout.base}
      ariaLabel="Arcs narratifs du roman et leurs relations"
      onBackgroundClick={onBackgroundClick}
    >
      {({ wasDrag }) => (
        <>
          <defs>
            {arcs.map((arc) => (
              <marker
                key={arc.id}
                id={`arrow-${arc.id}`}
                viewBox="0 0 14 14"
                refX={12}
                refY={7}
                markerWidth={14}
                markerHeight={14}
                markerUnits="userSpaceOnUse"
                orient="auto"
              >
                <path d="M1 1L13 7L1 13z" fill={arc.color} />
              </marker>
            ))}
          </defs>

          {/* Relations entre arcs */}
          {layout.edges.map(({ link, from, d, mid }) => {
            const selected = selection?.type === 'arcLink' && selection.id === link.id;
            const labelWidth = Math.max(0, Math.min(link.label.length, 26) * 6.6 + 18);
            return (
              <g key={link.id}>
                <path
                  d={d}
                  fill="none"
                  stroke={from.color}
                  strokeWidth={selected ? 5 : 3}
                  strokeLinecap="round"
                  markerEnd={`url(#arrow-${from.id})`}
                  opacity={0.9}
                />
                <path
                  d={d}
                  fill="none"
                  stroke="transparent"
                  strokeWidth={18}
                  className="cursor-pointer"
                  onClick={() => {
                    if (!wasDrag()) onLinkClick(link.id);
                  }}
                >
                  <title>{link.label || 'Relation entre arcs'}</title>
                </path>
                {link.label && (
                  <g transform={`translate(${mid.x} ${mid.y})`} className="pointer-events-none">
                    <rect x={-labelWidth / 2} y={-11} width={labelWidth} height={22} rx={11} fill="#1c1411" stroke={from.color} strokeWidth={1.5} />
                    <text y={4} textAnchor="middle" className="fill-amber-100 text-[11px]">
                      {shorten(link.label, 26)}
                    </text>
                  </g>
                )}
              </g>
            );
          })}

          {/* Cartes d'arcs */}
          {arcs.map((arc) => {
            const pos = layout.nodes.get(arc.id);
            if (!pos) return null;
            const isFrom = linkFromId === arc.id;
            const synopsis = wrapText(arc.synopsis, 33, 3);
            const count = arc.chapterIds.length;

            return (
              <g
                key={arc.id}
                transform={`translate(${pos.x} ${pos.y})`}
                role="button"
                tabIndex={0}
                aria-label={`Arc ${arc.name} : ${count} chapitre${count > 1 ? 's' : ''}. ${linkMode ? 'Relier cet arc' : 'Voir les chapitres'}`}
                className={`group outline-none ${linkMode ? 'cursor-crosshair' : 'cursor-pointer'}`}
                onClick={() => {
                  if (!wasDrag()) onArcClick(arc.id);
                }}
                onKeyDown={(event) => onKey(event, () => onArcClick(arc.id))}
              >
                <title>{arc.name}</title>
                {isFrom && (
                  <rect x={-8} y={-8} width={W + 16} height={H + 16} rx={22} fill="none" stroke={arc.color} strokeWidth={2.5} className="animate-pulse" />
                )}
                <rect
                  width={W}
                  height={H}
                  rx={16}
                  fill="#231915"
                  stroke={arc.color}
                  strokeWidth={isFrom ? 3.5 : 2}
                  className="transition-all group-hover:fill-[#2d211b] group-focus-visible:stroke-[4px]"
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
                <text x={W - 16} y={H - 16} textAnchor="end" className="fill-amber-300/60 text-[11px]">
                  Ouvrir ›
                </text>
              </g>
            );
          })}

          {/* Nouvel arc */}
          <g
            transform={`translate(${layout.placeholder.x} ${layout.placeholder.y})`}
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
        </>
      )}
    </GraphCanvas>
  );
}