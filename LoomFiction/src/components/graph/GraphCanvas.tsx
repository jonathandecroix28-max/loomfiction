import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent, ReactNode } from 'react';
import { IconAdd, IconFullscreen, IconMinus } from '../icons';
import { ActionButton } from '../ActionButton';

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface CanvasApi {
  /** Vrai si le geste en cours/venant de se terminer était un déplacement (pas un clic). */
  wasDrag: () => boolean;
}

interface Props {
  /** Zone affichée au départ (et au « recentrer »). Changer de zone = changer la `key` du composant. */
  base: Box;
  ariaLabel: string;
  children: (api: CanvasApi) => ReactNode;
  onBackgroundClick?: () => void;
}

const MIN_ZOOM = 0.35;
const MAX_ZOOM = 4;
const DRAG_THRESHOLD = 6;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/**
 * Toile SVG avec déplacement (glisser), zoom (molette, pincement, boutons) et recentrage.
 * Les enfants dessinent dans l'espace de coordonnées de `base`.
 */
export function GraphCanvas({ base, ariaLabel, children, onBackgroundClick }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [view, setView] = useState<Box>(base);
  const viewRef = useRef<Box>(base);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinchDistance = useRef<number | null>(null);
  const moved = useRef(0);

  const apply = useCallback((next: Box) => {
    viewRef.current = next;
    setView(next);
  }, []);

  /** Pixels écran → coordonnées du graphe (en tenant compte du centrage « meet » du SVG). */
  const project = (clientX: number, clientY: number, v: Box) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return { x: v.x, y: v.y, scale: 1 };
    const scale = Math.max(v.w / rect.width, v.h / rect.height);
    const offsetX = (rect.width - v.w / scale) / 2;
    const offsetY = (rect.height - v.h / scale) / 2;
    return {
      x: v.x + (clientX - rect.left - offsetX) * scale,
      y: v.y + (clientY - rect.top - offsetY) * scale,
      scale,
    };
  };

  const zoomAt = useCallback(
    (factor: number, clientX: number, clientY: number) => {
      const v = viewRef.current;
      const nextW = clamp(v.w / factor, base.w / MAX_ZOOM, base.w / MIN_ZOOM);
      const real = v.w / nextW;
      const nextH = v.h / real;
      const rect = svgRef.current?.getBoundingClientRect();
      if (!rect) return;
      const p = project(clientX, clientY, v);
      apply({ x: p.x - (p.x - v.x) / real, y: p.y - (p.y - v.y) / real, w: nextW, h: nextH });
    },
    [apply, base.w],
  );

  const zoomFromCenter = (factor: number) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (rect) zoomAt(factor, rect.left + rect.width / 2, rect.top + rect.height / 2);
  };

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      zoomAt(event.deltaY < 0 ? 1.12 : 1 / 1.12, event.clientX, event.clientY);
    };
    svg.addEventListener('wheel', onWheel, { passive: false });
    return () => svg.removeEventListener('wheel', onWheel);
  }, [zoomAt]);

  const onPointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.current.size === 1) moved.current = 0;
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinchDistance.current = Math.hypot(a.x - b.x, a.y - b.y);
    }
  };

  const onPointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const previous = pointers.current.get(event.pointerId);
    if (!previous) return;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinchDistance.current) {
        zoomAt(distance / pinchDistance.current, (a.x + b.x) / 2, (a.y + b.y) / 2);
      }
      pinchDistance.current = distance;
      moved.current = DRAG_THRESHOLD + 1;
      return;
    }

    const dx = event.clientX - previous.x;
    const dy = event.clientY - previous.y;
    moved.current += Math.abs(dx) + Math.abs(dy);
    if (moved.current <= DRAG_THRESHOLD) return;

    const v = viewRef.current;
    const { scale } = project(event.clientX, event.clientY, v);
    apply({ ...v, x: v.x - dx * scale, y: v.y - dy * scale });
  };

  const endPointer = (event: ReactPointerEvent<SVGSVGElement>) => {
    pointers.current.delete(event.pointerId);
    if (pointers.current.size < 2) pinchDistance.current = null;
  };

  const wasDrag = useCallback(() => moved.current > DRAG_THRESHOLD, []);

  return (
    <div className="relative min-h-0 flex-1">
      <svg
        ref={svgRef}
        viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
        role="group"
        aria-label={ariaLabel}
        className="size-full touch-none select-none"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endPointer}
        onPointerCancel={endPointer}
        onPointerLeave={endPointer}
        onClick={(event) => {
          if (event.target === event.currentTarget && !wasDrag()) onBackgroundClick?.();
        }}
      >
        {children({ wasDrag })}
      </svg>

      <div className="absolute bottom-3 right-3 flex flex-col gap-1.5 font-sans">
        <ActionButton icon={IconAdd} label="Zoom avant" tone="secondary" labels="never" onClick={() => zoomFromCenter(1.25)} />
        <ActionButton icon={IconMinus} label="Zoom arrière" tone="secondary" labels="never" onClick={() => zoomFromCenter(1 / 1.25)} />
        <ActionButton icon={IconFullscreen} label="Recentrer" tone="secondary" labels="never" onClick={() => apply(base)} />
      </div>
    </div>
  );
}