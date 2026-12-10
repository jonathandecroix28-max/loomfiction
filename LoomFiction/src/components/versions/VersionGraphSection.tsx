import { useMemo, useState, type ComponentProps, type KeyboardEvent } from 'react';
import { VersionList } from './VersionList';
import { ActionButton } from '../ActionButton';
import { IconLayers, IconList } from '../icons';
import { GraphCanvas, type Box } from '../graph/GraphCanvas';

type BaseVersion = ComponentProps<typeof VersionList>['versions'][number];

interface VersionLike {
  id: number;
  versionNumber: number;
  name?: string | null;
  updatedAt: string;
}

interface Props<T> {
  versions: T[];
  selectedId: number | null;
  onView: (version: T) => void;
  onDelete: (version: T) => void | Promise<void>;
  /** Nom du parent affiché au centre, ex. « Manuscrit », « Idée », « Fiche ». */
  currentLabel: string;
  /** Ligne secondaire facultative sous chaque version (ex. « 5 cartes »). Par défaut : la date. */
  detailOf?: (version: T) => string;
}

type ViewMode = 'graph' | 'list';
const VIEW_KEY = 'loomfiction:versions-view';

function readView(): ViewMode {
  try {
    return localStorage.getItem(VIEW_KEY) === 'list' ? 'list' : 'graph';
  } catch {
    return 'graph';
  }
}

const THREADS = ['#d97706', '#0284c7', '#059669', '#7c3aed', '#db2777', '#dc2626', '#65a30d', '#0d9488'];
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
const SPACING = 120;
const HUB_RADIUS = 42;
const NODE_RADIUS = 32;

const threadOf = (versionNumber: number) => THREADS[Math.abs(versionNumber) % THREADS.length];
const shorten = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);
const formatDate = (iso: string) => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
};

interface PlacedNode<T> {
  version: T;
  info: VersionLike;
  x: number;
  y: number;
  color: string;
}

/**
 * Les versions d'un chapitre, d'une idée ou d'une fiche, en constellation autour de l'élément actuel :
 * la plus récente au plus près du centre. Un clic sélectionne la version (comparaison affichée par la page).
 * Bascule « Toile / Liste » mémorisée ; la liste d'origine reste disponible telle quelle.
 */
export function VersionGraphSection<T extends BaseVersion & VersionLike>({
  versions,
  selectedId,
  onView,
  onDelete,
  currentLabel,
  detailOf,
}: Props<T>) {
  const [view, setView] = useState<ViewMode>(readView);
  const [hovered, setHovered] = useState<number | null>(null);

  const changeView = (next: ViewMode) => {
    setView(next);
    try {
      localStorage.setItem(VIEW_KEY, next);
    } catch {
      // stockage indisponible : le choix vaut pour cette session seulement
    }
  };

  const { nodes, base } = useMemo(() => {
    const newestFirst = [...versions].sort((a, b) => b.versionNumber - a.versionNumber);
    const placed: PlacedNode<T>[] = newestFirst.map((version, index) => {
      const info: VersionLike = version;
      const angle = index * GOLDEN_ANGLE - Math.PI / 2;
      const distance = SPACING * Math.sqrt(index + 1);
      return {
        version,
        info,
        x: Math.cos(angle) * distance,
        y: Math.sin(angle) * distance,
        color: threadOf(info.versionNumber),
      };
    });

    const pad = 100;
    const minX = Math.min(-HUB_RADIUS, ...placed.map((n) => n.x - NODE_RADIUS)) - pad;
    const maxX = Math.max(HUB_RADIUS, ...placed.map((n) => n.x + NODE_RADIUS)) + pad;
    const minY = Math.min(-HUB_RADIUS, ...placed.map((n) => n.y - NODE_RADIUS)) - pad;
    const maxY = Math.max(HUB_RADIUS, ...placed.map((n) => n.y + NODE_RADIUS)) + pad + 20;
    return { nodes: placed, base: { x: minX, y: minY, w: maxX - minX, h: maxY - minY } satisfies Box };
  }, [versions]);

  const selected = nodes.find((n) => n.info.id === selectedId) ?? null;

  const onKey = (event: KeyboardEvent, node: PlacedNode<T>) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onView(node.version);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2 font-sans">
        <p className="text-[11px] sm:text-xs uppercase tracking-[0.28em] text-amber-200/40">
          {versions.length} {versions.length > 1 ? 'versions' : 'version'}
        </p>
        <div className="flex items-center gap-1.5">
          <ActionButton
            icon={IconLayers}
            label="Toile"
            tone={view === 'graph' ? 'active' : 'secondary'}
            aria-pressed={view === 'graph'}
            onClick={() => changeView('graph')}
          />
          <ActionButton
            icon={IconList}
            label="Liste"
            tone={view === 'list' ? 'active' : 'secondary'}
            aria-pressed={view === 'list'}
            onClick={() => changeView('list')}
          />
        </div>
      </div>

      {view === 'list' ? (
        <VersionList versions={versions} selectedId={selectedId} onView={onView} onDelete={onDelete} />
      ) : versions.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-amber-900/30 bg-neutral-950/50 px-6 py-10 text-center font-sans text-sm text-amber-200/50">
          Aucune version pour le moment.
        </div>
      ) : (
        <>
          <div className="relative flex h-[22rem] overflow-hidden rounded-2xl border border-amber-900/25 bg-neutral-950/60 sm:h-[28rem]">
            <GraphCanvas
              key={`${Math.round(base.w)}x${Math.round(base.h)}`}
              base={base}
              ariaLabel={`Versions de l’élément : ${versions.length} reliées à ${currentLabel}`}
            >
              {({ wasDrag }) => (
                <>
                  <defs>
                    <radialGradient id="version-node" cx="35%" cy="30%" r="80%">
                      <stop offset="0%" style={{ stopColor: 'var(--g-grad-a)' }} />
                      <stop offset="100%" style={{ stopColor: 'var(--g-grad-b)' }} />
                    </radialGradient>
                  </defs>

                  {nodes.map((node) => {
                    const active = hovered === node.info.id || selectedId === node.info.id;
                    const midX = node.x * 0.5 - node.y * 0.12;
                    const midY = node.y * 0.5 + node.x * 0.12;
                    return (
                      <path
                        key={`thread-${node.info.id}`}
                        d={`M0 0 Q ${midX} ${midY} ${node.x} ${node.y}`}
                        fill="none"
                        stroke={node.color}
                        strokeWidth={active ? 3.5 : 2}
                        opacity={active ? 0.9 : 0.3}
                        className="transition-all"
                      />
                    );
                  })}

                  <g aria-hidden="true">
                    <circle r={HUB_RADIUS} style={{ fill: 'var(--g-node)' }} stroke="#92400e" strokeWidth={2} />
                    <text y={-2} textAnchor="middle" className="fill-amber-100 text-[13px] font-bold">
                      Actuel
                    </text>
                    <text y={14} textAnchor="middle" className="fill-amber-200/60 text-[10px] uppercase tracking-widest">
                      {shorten(currentLabel, 10)}
                    </text>
                  </g>

                  {nodes.map((node) => {
                    const { info } = node;
                    const isSelected = selectedId === info.id;
                    const isHot = hovered === info.id;
                    const title = info.name?.trim() ? `v${info.versionNumber} — ${info.name}` : `v${info.versionNumber}`;
                    const detail = detailOf ? detailOf(node.version) : formatDate(info.updatedAt);

                    return (
                      <g
                        key={info.id}
                        transform={`translate(${node.x} ${node.y})`}
                        role="button"
                        tabIndex={0}
                        aria-label={`Comparer la version ${info.versionNumber}`}
                        aria-pressed={isSelected}
                        className="group cursor-pointer outline-none"
                        onPointerEnter={(e) => e.pointerType === 'mouse' && setHovered(info.id)}
                        onPointerLeave={() => setHovered((current) => (current === info.id ? null : current))}
                        onFocus={() => setHovered(info.id)}
                        onBlur={() => setHovered((current) => (current === info.id ? null : current))}
                        onClick={() => {
                          if (!wasDrag()) onView(node.version);
                        }}
                        onKeyDown={(event) => onKey(event, node)}
                      >
                        <title>{title}</title>
                        <circle
                          r={NODE_RADIUS + 7}
                          fill="none"
                          stroke={node.color}
                          strokeWidth={isSelected ? 3 : 2}
                          opacity={isSelected ? 1 : isHot ? 0.9 : 0}
                          className="transition-opacity group-focus-visible:opacity-100"
                        />
                        <circle r={NODE_RADIUS} fill="url(#version-node)" stroke={node.color} strokeWidth={3} />
                        <text y={6} textAnchor="middle" className="fill-amber-100 font-display text-[17px] font-bold">
                          v{info.versionNumber}
                        </text>
                        <text
                          y={NODE_RADIUS + 20}
                          textAnchor="middle"
                          className="fill-amber-100 text-[13px] font-semibold"
                          style={{ stroke: 'var(--g-halo)' }}
                          strokeWidth={4}
                          paintOrder="stroke"
                        >
                          {shorten(info.name?.trim() || `Version ${info.versionNumber}`, 20)}
                        </text>
                        <text
                          y={NODE_RADIUS + 36}
                          textAnchor="middle"
                          className="fill-amber-200/60 text-[11px]"
                          style={{ stroke: 'var(--g-halo)' }}
                          strokeWidth={3}
                          paintOrder="stroke"
                        >
                          {detail}
                        </text>
                      </g>
                    );
                  })}
                </>
              )}
            </GraphCanvas>
            <p className="pointer-events-none absolute bottom-2 left-3 max-w-[70%] font-sans text-[11px] text-amber-200/45">
              Cliquez sur une version pour la comparer. Glissez pour déplacer, molette ou pincement pour zoomer.
            </p>
          </div>

          {selected && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-900/25 bg-neutral-950/60 px-3 py-2 font-sans">
              <p className="min-w-0 truncate text-sm text-amber-100">
                v{selected.info.versionNumber}
                {selected.info.name?.trim() ? ` — ${selected.info.name}` : ''}
                <span className="ml-2 text-xs text-amber-200/50">{formatDate(selected.info.updatedAt)}</span>
              </p>
              <button
                type="button"
                onClick={() => onDelete(selected.version)}
                className="rounded-lg border border-red-900/40 bg-red-950/30 px-3 py-1 text-xs text-red-200 transition-colors hover:bg-red-950/60 cursor-pointer"
              >
                Supprimer
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}