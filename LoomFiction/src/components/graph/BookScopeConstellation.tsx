import { useMemo, useState } from 'react';
import type { KeyboardEvent } from 'react';
import type { BookResponse } from '../../types/book';
import { IconBooks } from '../icons';
import { GraphCanvas, type Box } from './GraphCanvas';

interface Props {
  books: BookResponse[];
  countOf: (bookId: number) => number;
  orphanCount: number;
  unit: { one: string; many: string };
  detailOf?: (bookId: number | null) => string;
  ariaLabel: string;
  onOpenBook: (bookId: number) => void;
  onOpenOrphans: () => void;
}

const THREADS = ['#d97706', '#0284c7', '#059669', '#7c3aed', '#db2777', '#dc2626', '#65a30d', '#0d9488'];
const ORPHAN_COLOR = '#a8a29e';
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
const SPACING = 175;
const HUB_RADIUS = 44;

const threadOf = (id: number) => THREADS[Math.abs(id) % THREADS.length];
const radiusOf = (count: number) => 40 + Math.min(count, 30) * 0.6;
const shorten = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);

interface PlacedNode {
  key: string;
  book: BookResponse | null; 
  count: number;
  x: number;
  y: number;
  r: number;
  color: string;
}

/**
 * Les romans en constellation autour du métier (même mise en page que BookConstellation),
 * réutilisable pour n'importe quel compteur par roman. Le nœud « Sans roman » est placé en premier,
 * au plus près du métier, pour rester à la même place quand on ajoute des romans.
 */
export function BookScopeConstellation({
  books,
  countOf,
  orphanCount,
  unit,
  detailOf,
  ariaLabel,
  onOpenBook,
  onOpenOrphans,
}: Props) {
  const [hovered, setHovered] = useState<string | null>(null);

  const { nodes, base } = useMemo(() => {
    const entries: (BookResponse | null)[] = [null, ...books];
    const placed: PlacedNode[] = entries.map((book, index) => {
      const angle = index * GOLDEN_ANGLE - Math.PI / 2;
      const distance = SPACING * Math.sqrt(index + 1);
      const count = book ? countOf(book.id) : orphanCount;
      return {
        key: book ? `book-${book.id}` : 'orphans',
        book,
        count,
        x: Math.cos(angle) * distance,
        y: Math.sin(angle) * distance,
        r: radiusOf(count),
        color: book ? threadOf(book.id) : ORPHAN_COLOR,
      };
    });

    const pad = 110;
    const minX = Math.min(-HUB_RADIUS, ...placed.map((n) => n.x - n.r)) - pad;
    const maxX = Math.max(HUB_RADIUS, ...placed.map((n) => n.x + n.r)) + pad;
    const minY = Math.min(-HUB_RADIUS, ...placed.map((n) => n.y - n.r)) - pad;
    const maxY = Math.max(HUB_RADIUS, ...placed.map((n) => n.y + n.r)) + pad + 30;
    return { nodes: placed, base: { x: minX, y: minY, w: maxX - minX, h: maxY - minY } satisfies Box };
  }, [books, countOf, orphanCount]);

  const activate = (node: PlacedNode) => (node.book ? onOpenBook(node.book.id) : onOpenOrphans());
  const onKey = (event: KeyboardEvent, node: PlacedNode) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      activate(node);
    }
  };

  return (
    <GraphCanvas key={`${Math.round(base.w)}x${Math.round(base.h)}`} base={base} ariaLabel={ariaLabel}>
      {({ wasDrag }) => (
        <>
          <defs>
            <radialGradient id="scope-book-node" cx="35%" cy="30%" r="80%">
              <stop offset="0%" style={{ stopColor: 'var(--g-grad-a)' }} />
              <stop offset="100%" style={{ stopColor: 'var(--g-grad-b)' }} />
            </radialGradient>
          </defs>

          {nodes.map((node) => {
            const active = hovered === node.key;
            const midX = node.x * 0.5 - node.y * 0.12;
            const midY = node.y * 0.5 + node.x * 0.12;
            return (
              <path
                key={`thread-${node.key}`}
                d={`M0 0 Q ${midX} ${midY} ${node.x} ${node.y}`}
                fill="none"
                stroke={node.color}
                strokeWidth={active ? 3.5 : 2}
                strokeDasharray={node.book ? undefined : '6 8'}
                opacity={active ? 0.9 : 0.35}
                className="transition-all"
              />
            );
          })}

          <g aria-hidden="true">
            <circle r={HUB_RADIUS} style={{ fill: 'var(--g-node)' }} stroke="#92400e" strokeWidth={2} />
            <IconBooks x={-14} y={-20} width={28} height={28} className="text-amber-400" />
            <text y={26} textAnchor="middle" className="fill-amber-200/70 text-[10px] uppercase tracking-widest">
              Métier
            </text>
          </g>

          {nodes.map((node) => {
            const { book, count } = node;
            const label = book ? book.title : 'Sans roman';
            const isHot = hovered === node.key;
            const countLabel = `${count} ${count > 1 ? unit.many : unit.one}`;
            const detail = detailOf?.(book ? book.id : null) ?? '';

            return (
              <g
                key={node.key}
                transform={`translate(${node.x} ${node.y})`}
                role="button"
                tabIndex={0}
                aria-label={`Ouvrir ${book ? `« ${book.title} »` : 'les éléments sans roman'} : ${countLabel}`}
                className="group cursor-pointer outline-none"
                opacity={count === 0 ? 0.6 : 1}
                onPointerEnter={(e) => e.pointerType === 'mouse' && setHovered(node.key)}
                onPointerLeave={() => setHovered((current) => (current === node.key ? null : current))}
                onFocus={() => setHovered(node.key)}
                onBlur={() => setHovered((current) => (current === node.key ? null : current))}
                onClick={() => {
                  if (!wasDrag()) activate(node);
                }}
                onKeyDown={(event) => onKey(event, node)}
              >
                <title>{label}</title>
                <circle
                  r={node.r + 7}
                  fill="none"
                  stroke={node.color}
                  strokeWidth={2}
                  opacity={isHot ? 0.9 : 0}
                  className="transition-opacity group-focus-visible:opacity-100"
                />

                {book ? (
                  <>
                    <clipPath id={`scope-clip-${node.key}`}>
                      <circle r={node.r} />
                    </clipPath>
                    <circle r={node.r} fill="url(#scope-book-node)" stroke={node.color} strokeWidth={3} />
                    {book.coverImage ? (
                      <image
                        href={book.coverImage}
                        x={-node.r}
                        y={-node.r}
                        width={node.r * 2}
                        height={node.r * 2}
                        preserveAspectRatio="xMidYMid slice"
                        clipPath={`url(#scope-clip-${node.key})`}
                      />
                    ) : (
                      <text y={node.r * 0.32} textAnchor="middle" className="fill-amber-100 font-display font-bold" fontSize={node.r * 0.95}>
                        {book.title.trim().charAt(0).toUpperCase() || '?'}
                      </text>
                    )}
                    <g transform={`translate(${node.r * 0.72} ${node.r * 0.72})`}>
                      <circle r={14} style={{ fill: 'var(--g-node-bg)' }} stroke={node.color} strokeWidth={2} />
                      <text y={4.5} textAnchor="middle" className="fill-amber-100 text-[12px] font-bold">
                        {count}
                      </text>
                    </g>
                  </>
                ) : (
                  <>
                    <circle r={node.r} style={{ fill: 'var(--g-node-bg)' }} stroke={node.color} strokeWidth={2.5} strokeDasharray="7 7" opacity={0.9} />
                    <text y={node.r * 0.3} textAnchor="middle" className="fill-amber-200 font-display font-bold" fontSize={node.r * 0.85}>
                      {count}
                    </text>
                  </>
                )}

                <text
                  y={node.r + 22}
                  textAnchor="middle"
                  className="fill-amber-100 text-[14px] font-semibold"
                  style={{ stroke: 'var(--g-halo)' }}
                  strokeWidth={4}
                  paintOrder="stroke"
                >
                  {shorten(label, 22)}
                </text>
                <text
                  y={node.r + 40}
                  textAnchor="middle"
                  className="fill-amber-200/60 text-[11px]"
                  style={{ stroke: 'var(--g-halo)' }}
                  strokeWidth={3}
                  paintOrder="stroke"
                >
                  {detail || countLabel}
                </text>
              </g>
            );
          })}
        </>
      )}
    </GraphCanvas>
  );
}