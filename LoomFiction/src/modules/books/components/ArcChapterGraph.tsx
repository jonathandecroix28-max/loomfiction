import { useMemo } from 'react';
import type { KeyboardEvent } from 'react';
import type { ChapterResponse } from '../../../types/chapter';
import type { Arc, GraphSelection } from '../../../types/arc';
import { GraphCanvas, type Box } from '../../../components/graph/GraphCanvas';
import { wrapText } from '../utils/svgText';

interface Props {
  arc: Arc;
  chapters: ChapterResponse[];
  allArcs: Arc[];
  vertical: boolean;
  selection: GraphSelection | null;
  onChapterClick: (chapterId: number) => void;
  onAddClick: () => void;
  onBackgroundClick: () => void;
}

const R = 28;
const STEP_H = 150;
const STEP_V = 112;
const MAX_DOTS = 5;

/** Les chapitres d'un arc, dans l'ordre du récit : un fil de la couleur de l'arc les relie. */
export function ArcChapterGraph({
  arc,
  chapters,
  allArcs,
  vertical,
  selection,
  onChapterClick,
  onAddClick,
  onBackgroundClick,
}: Props) {
  const total = chapters.length + 1; // + le nœud « ajouter »
  const step = vertical ? STEP_V : STEP_H;

  const base = useMemo<Box>(() => {
    const length = (total - 1) * step;
    return vertical
      ? { x: -90, y: -90, w: 420, h: Math.min(length + 200, 420 * 2.1) }
      : { x: -100, y: -110, w: Math.min(length + 220, 260 * 3.2), h: 290 };
  }, [total, step, vertical]);

  const at = (index: number) => (vertical ? { x: 0, y: index * step } : { x: index * step, y: 0 });
  const sharedArcs = (chapterId: number) => allArcs.filter((a) => a.id !== arc.id && a.chapterIds.includes(chapterId));

  const onKey = (event: KeyboardEvent, action: () => void) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      action();
    }
  };

  return (
    <GraphCanvas
      key={`arc-${arc.id}-${vertical ? 'v' : 'h'}-${total}`}
      base={base}
      ariaLabel={`Chapitres de l’arc ${arc.name}`}
      onBackgroundClick={onBackgroundClick}
    >
      {({ wasDrag }) => (
        <>
          <defs>
            <marker id="chapter-arrow" viewBox="0 0 14 14" refX={12} refY={7} markerWidth={14} markerHeight={14} markerUnits="userSpaceOnUse" orient="auto">
              <path d="M1 1L13 7L1 13z" fill={arc.color} />
            </marker>
          </defs>

          {/* Le fil de l'arc, de chapitre en chapitre */}
          {chapters.map((chapter, index) => {
            if (index === chapters.length - 1) return null;
            const a = at(index);
            const b = at(index + 1);
            const gap = R + 6;
            const [x1, y1, x2, y2] = vertical
              ? [a.x, a.y + gap, b.x, b.y - gap - 4]
              : [a.x + gap, a.y, b.x - gap - 4, b.y];
            return (
              <line key={`edge-${chapter.id}`} x1={x1} y1={y1} x2={x2} y2={y2} stroke={arc.color} strokeWidth={3} strokeLinecap="round" markerEnd="url(#chapter-arrow)" opacity={0.85} />
            );
          })}

          {chapters.map((chapter, index) => {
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
                {selected && <circle r={R + 8} fill="none" stroke="#fcd34d" strokeWidth={2} />}
                <circle r={R} fill={selected ? '#78350f' : '#231915'} stroke={arc.color} strokeWidth={3.5} />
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

                {/* Autres arcs qui passent aussi par ce chapitre */}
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

          {/* Ajouter des chapitres à l'arc */}
          <g
            transform={`translate(${at(chapters.length).x} ${at(chapters.length).y})`}
            role="button"
            tabIndex={0}
            aria-label="Ajouter des chapitres à cet arc"
            className="cursor-pointer outline-none"
            onClick={() => {
              if (!wasDrag()) onAddClick();
            }}
            onKeyDown={(event) => onKey(event, onAddClick)}
          >
            <circle r={R} fill="#1c1411" stroke={arc.color} strokeWidth={2.5} strokeDasharray="6 6" opacity={0.85} />
            <path d="M-11 0h22M0 -11v22" stroke={arc.color} strokeWidth={3.5} strokeLinecap="round" />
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

          {chapters.length === 0 && (
            <text
              x={vertical ? 0 : 0}
              y={vertical ? 70 : -60}
              textAnchor="middle"
              className="fill-amber-200/50 text-[13px] italic"
            >
              Aucun chapitre dans cet arc pour l’instant.
            </text>
          )}
        </>
      )}
    </GraphCanvas>
  );
}