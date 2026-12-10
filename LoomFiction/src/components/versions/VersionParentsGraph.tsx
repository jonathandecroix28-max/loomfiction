import { useMemo, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { IconBooks } from '../icons';
import { GraphCanvas, type Box } from '../graph/GraphCanvas';

export type ParentKind = 'chapter' | 'idea' | 'sheet';

export interface ParentNode {
  key: string;
  kind: ParentKind;
  title: string;
  parentPath: string | null;
  versions: { id: number; number: number; name: string; path: string | null }[];
}

export interface GhostNode {
  key: string;
  kind: ParentKind;
  title: string;
  count: number;
  latestNumber: number;
  daysLeft: number;
}

interface Props {
  hubLabel: string;
  hubDetail: string;
  parents: ParentNode[];
  ghosts: GhostNode[];
  selectedKey: string | null;
  onSelect: (key: string | null) => void;
  ariaLabel: string;
}

export const KIND_LABEL: Record<ParentKind, string> = { chapter: 'Chapitre', idea: 'Idée', sheet: 'Fiche' };
const KIND_SHORT: Record<ParentKind, string> = { chapter: 'Chap.', idea: 'Idée', sheet: 'Fiche' };
const KIND_COLOR: Record<ParentKind, string> = { chapter: '#d97706', idea: '#0284c7', sheet: '#059669' };

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
const SPACING = 130;
const HUB_RADIUS = 48;

const radiusOf = (count: number) => 28 + Math.min(count, 20) * 1.1;
const shorten = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);

interface PlacedNode {
  key: string;
  kind: ParentKind;
  title: string;
  count: number;
  ghost: boolean;
  sub: string;
  x: number;
  y: number;
  r: number;
}


export function VersionParentsGraph({ hubLabel, hubDetail, parents, ghosts, selectedKey, onSelect, ariaLabel }: Props) {
  const [hovered, setHovered] = useState<string | null>(null);

  const { nodes, base } = useMemo(() => {
    const entries: PlacedNode[] = [
      ...parents.map((parent) => ({
        key: parent.key,
        kind: parent.kind,
        title: parent.title,
        count: parent.versions.length,
        ghost: false,
        sub: `${parent.versions.length} ${parent.versions.length > 1 ? 'versions' : 'version'}`,
        x: 0,
        y: 0,
        r: 0,
      })),
      ...ghosts.map((ghost) => ({
        key: ghost.key,
        kind: ghost.kind,
        title: ghost.title,
        count: ghost.count,
        ghost: true,
        sub: ghost.daysLeft === 0 ? 'sans parent · suppression imminente' : `sans parent · supprimé dans ${ghost.daysLeft} j`,
        x: 0,
        y: 0,
        r: 0,
      })),
    ];

    const placed = entries.map((node, index) => {
      const angle = index * GOLDEN_ANGLE - Math.PI / 2;
      const distance = SPACING * Math.sqrt(index + 1);
      return { ...node, x: Math.cos(angle) * distance, y: Math.sin(angle) * distance, r: radiusOf(node.count) };
    });

    const pad = 110;
    const minX = Math.min(-HUB_RADIUS, ...placed.map((n) => n.x - n.r)) - pad;
    const maxX = Math.max(HUB_RADIUS, ...placed.map((n) => n.x + n.r)) + pad;
    const minY = Math.min(-HUB_RADIUS, ...placed.map((n) => n.y - n.r)) - pad;
    const maxY = Math.max(HUB_RADIUS, ...placed.map((n) => n.y + n.r)) + pad + 30;
    return { nodes: placed, base: { x: minX, y: minY, w: maxX - minX, h: maxY - minY } satisfies Box };
  }, [parents, ghosts]);

  const onKey = (event: KeyboardEvent, key: string) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onSelect(key === selectedKey ? null : key);
    }
  };

  return (
    <>
      <GraphCanvas key={`${Math.round(base.w)}x${Math.round(base.h)}`} base={base} ariaLabel={ariaLabel}>
        {({ wasDrag }) => (
          <>
            <defs>
              <radialGradient id="vp-node" cx="35%" cy="30%" r="80%">
                <stop offset="0%" style={{ stopColor: 'var(--g-grad-a)' }} />
                <stop offset="100%" style={{ stopColor: 'var(--g-grad-b)' }} />
              </radialGradient>
            </defs>

            {nodes.map((node) => {
              const active = hovered === node.key || selectedKey === node.key;
              const midX = node.x * 0.5 - node.y * 0.12;
              const midY = node.y * 0.5 + node.x * 0.12;
              return (
                <path
                  key={`thread-${node.key}`}
                  d={`M0 0 Q ${midX} ${midY} ${node.x} ${node.y}`}
                  fill="none"
                  stroke={KIND_COLOR[node.kind]}
                  strokeWidth={active ? 3.5 : 2}
                  strokeDasharray={node.ghost ? '6 8' : undefined}
                  opacity={node.ghost ? (active ? 0.6 : 0.22) : active ? 0.9 : 0.35}
                  className="transition-all"
                />
              );
            })}

            <g aria-hidden="true">
              <circle r={HUB_RADIUS} style={{ fill: 'var(--g-node)' }} stroke="#92400e" strokeWidth={2} />
              <IconBooks x={-12} y={-26} width={24} height={24} className="text-amber-400" />
              <text y={10} textAnchor="middle" className="fill-amber-100 text-[11px] font-semibold">
                {shorten(hubLabel, 14)}
              </text>
              <text y={24} textAnchor="middle" className="fill-amber-200/60 text-[9px]">
                {hubDetail}
              </text>
            </g>

            {nodes.map((node) => {
              const color = KIND_COLOR[node.kind];
              const isSelected = selectedKey === node.key;
              const isHot = hovered === node.key;

              return (
                <g
                  key={node.key}
                  transform={`translate(${node.x} ${node.y})`}
                  role="button"
                  tabIndex={0}
                  aria-pressed={isSelected}
                  aria-label={
                    node.ghost
                      ? `${KIND_LABEL[node.kind]} supprimé « ${node.title} » : ${node.count} versions sans parent`
                      : `${KIND_LABEL[node.kind]} « ${node.title} » : ${node.count} versions`
                  }
                  className="group cursor-pointer outline-none"
                  onPointerEnter={(e) => e.pointerType === 'mouse' && setHovered(node.key)}
                  onPointerLeave={() => setHovered((current) => (current === node.key ? null : current))}
                  onFocus={() => setHovered(node.key)}
                  onBlur={() => setHovered((current) => (current === node.key ? null : current))}
                  onClick={() => {
                    if (!wasDrag()) onSelect(isSelected ? null : node.key);
                  }}
                  onKeyDown={(event) => onKey(event, node.key)}
                >
                  <title>{node.ghost ? `${node.title} (supprimé)` : node.title}</title>
                  <circle
                    r={node.r + 7}
                    fill="none"
                    stroke={color}
                    strokeWidth={isSelected ? 3 : 2}
                    strokeDasharray={node.ghost ? '5 6' : undefined}
                    opacity={isSelected ? 1 : isHot ? 0.8 : 0}
                    className="transition-opacity group-focus-visible:opacity-100"
                  />

                  {node.ghost ? (
                    <circle
                      r={node.r}
                      fill={color}
                      fillOpacity={0.06}
                      stroke={color}
                      strokeWidth={2.5}
                      strokeDasharray="7 7"
                      opacity={0.7}
                    />
                  ) : (
                    <circle r={node.r} fill="url(#vp-node)" stroke={color} strokeWidth={3} />
                  )}

                  <text
                    y={4}
                    textAnchor="middle"
                    className={node.ghost ? 'fill-amber-100/55 text-[11px] font-semibold italic' : 'fill-amber-100 text-[11px] font-semibold'}
                  >
                    {KIND_SHORT[node.kind]}
                  </text>

                  <g transform={`translate(${node.r * 0.72} ${node.r * 0.72})`} opacity={node.ghost ? 0.75 : 1}>
                    <circle
                      r={13}
                      style={{ fill: 'var(--g-node-bg)' }}
                      stroke={color}
                      strokeWidth={2}
                      strokeDasharray={node.ghost ? '3 3' : undefined}
                    />
                    <text y={4} textAnchor="middle" className="fill-amber-100 text-[11px] font-bold">
                      {node.count}
                    </text>
                  </g>

                  <text
                    y={node.r + 22}
                    textAnchor="middle"
                    className={node.ghost ? 'fill-amber-100/60 text-[13px] font-semibold italic' : 'fill-amber-100 text-[13px] font-semibold'}
                    style={{ stroke: 'var(--g-halo)' }}
                    strokeWidth={4}
                    paintOrder="stroke"
                  >
                    {shorten(node.title, 22)}
                  </text>
                  <text
                    y={node.r + 38}
                    textAnchor="middle"
                    className={node.ghost ? 'fill-red-300/70 text-[10.5px]' : 'fill-amber-200/60 text-[10.5px]'}
                    style={{ stroke: 'var(--g-halo)' }}
                    strokeWidth={3}
                    paintOrder="stroke"
                  >
                    {node.sub}
                  </text>
                </g>
              );
            })}

            {nodes.length === 0 && (
              <text y={HUB_RADIUS + 34} textAnchor="middle" className="fill-amber-200/50 text-[13px]">
                Aucune version ici pour le moment.
              </text>
            )}
          </>
        )}
      </GraphCanvas>

      <div
        className="pointer-events-none absolute right-3 top-3 flex flex-col gap-1 rounded-xl border border-amber-900/25 bg-neutral-950/80 px-3 py-2 font-sans text-[11px] text-amber-200/70"
        aria-hidden="true"
      >
        {(Object.keys(KIND_COLOR) as ParentKind[]).map((kind) => (
          <span key={kind} className="flex items-center gap-2">
            <span className="inline-block size-2.5 rounded-full" style={{ backgroundColor: KIND_COLOR[kind] }} />
            {KIND_LABEL[kind]}
          </span>
        ))}
        <span className="flex items-center gap-2 text-amber-200/55">
          <span className="inline-block size-2.5 rounded-full border border-dashed border-amber-200/70" />
          Sans parent
        </span>
      </div>
    </>
  );
}