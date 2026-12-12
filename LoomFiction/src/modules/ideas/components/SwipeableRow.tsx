import { useEffect, useRef, useState } from 'react';
import type { ComponentType, PointerEvent as ReactPointerEvent, ReactNode } from 'react';

export interface SwipeAction {
  key: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
  tone?: 'primary' | 'neutral' | 'danger';
  onSelect: () => void;
}

interface Props {
  children: ReactNode;
  leftActions?: SwipeAction[];
  rightActions?: SwipeAction[];
  className?: string;
}

const ACTION_W = 76; 
const LOCK_PX = 8; 
const SNAP_RATIO = 0.4; 

const TONE: Record<NonNullable<SwipeAction['tone']>, string> = {
  primary: 'bg-amber-700 text-amber-50 active:bg-amber-600',
  neutral: 'bg-neutral-700 text-amber-100 active:bg-neutral-600',
  danger: 'bg-red-800 text-red-50 active:bg-red-700',
};


export function SwipeableRow({ children, leftActions = [], rightActions = [], className = '' }: Props) {
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; base: number; axis: 'h' | 'v' | null } | null>(null);
  const moved = useRef(false);

  const leftW = leftActions.length * ACTION_W;
  const rightW = rightActions.length * ACTION_W;
  const clamp = (v: number) => Math.max(-rightW, Math.min(leftW, v));

  useEffect(() => {
    if (offset === 0) return;
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOffset(0);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [offset]);

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse') return;
    drag.current = { x: e.clientX, y: e.clientY, base: offset, axis: null };
    moved.current = false;
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.axis === 'v') return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;

    if (d.axis === null) {
      if (Math.abs(dx) < LOCK_PX && Math.abs(dy) < LOCK_PX) return;
      d.axis = Math.abs(dx) > Math.abs(dy) ? 'h' : 'v';
      if (d.axis === 'v') return;
      e.currentTarget.setPointerCapture(e.pointerId);
      setDragging(true);
    }

    moved.current = true;
    setOffset(clamp(d.base + dx));
  };

  const endDrag = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    drag.current = null;
    if (!d || d.axis !== 'h') return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    setDragging(false);
    setOffset((o) => (o > leftW * SNAP_RATIO ? leftW : o < -rightW * SNAP_RATIO ? -rightW : 0));
    setTimeout(() => {
      moved.current = false;
    }, 0);
  };

  const run = (action: SwipeAction) => {
    setOffset(0);
    action.onSelect();
  };

  const renderActions = (actions: SwipeAction[], side: 'left' | 'right') => (
    <div className={`absolute inset-y-0 flex ${side === 'left' ? 'left-0' : 'right-0'}`}>
      {actions.map(({ key, label, icon: Icon, tone = 'neutral', onSelect }) => (
        <button
          key={key}
          type="button"
          onClick={() => run({ key, label, icon: Icon, tone, onSelect })}
          style={{ width: ACTION_W }}
          className={`flex cursor-pointer flex-col items-center justify-center gap-1 px-1 text-[11px] font-medium ${TONE[tone]}`}
        >
          <Icon className="size-4" aria-hidden="true" />
          <span className="max-w-full truncate">{label}</span>
        </button>
      ))}
    </div>
  );

  const showActions = offset !== 0 || dragging;

  return (
    <div ref={rootRef} className={`relative overflow-hidden rounded-xl ${className}`}>
      {showActions && offset >= 0 && leftActions.length > 0 && renderActions(leftActions, 'left')}
      {showActions && offset <= 0 && rightActions.length > 0 && renderActions(rightActions, 'right')}

      <div
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onClickCapture={(e) => {
          if (moved.current) {
            e.preventDefault();
            e.stopPropagation();
          } else if (offset !== 0) {
            e.preventDefault();
            e.stopPropagation();
            setOffset(0);
          }
        }}
        style={{ transform: `translateX(${offset}px)`, touchAction: 'pan-y' }}
        className={`relative bg-neutral-950 ${dragging ? '' : 'transition-transform duration-200 ease-out'}`}
      >
        {children}
      </div>
    </div>
  );
}