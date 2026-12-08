import type { ReactNode } from 'react';
import { IconClose } from '../../../components/icons';
import { ActionButton } from './ActionButton';

const SIZES = { sm: 'sm:w-96', md: 'sm:w-md', lg: 'sm:w-lg' } as const;

interface ShellProps {
  label: string;
  side?: 'left' | 'right';
  size?: keyof typeof SIZES;
  children: ReactNode;
}

/** Tiroir : plein écran sur mobile, panneau latéral dès 640px. */
export function DrawerShell({ label, side = 'left', size = 'md', children }: ShellProps) {
  const sideClass = side === 'left' ? 'left-0 sm:border-r' : 'right-0 sm:border-l';
  return (
    <aside
      aria-label={label}
      className={`absolute inset-y-0 z-20 flex w-full max-w-full flex-col border-amber-900/40 bg-neutral-950/95 shadow-2xl backdrop-blur-md ${sideClass} ${SIZES[size]}`}
    >
      {children}
    </aside>
  );
}

interface HeaderProps {
  title: string;
  subtitle?: string;
  closeLabel: string;
  onClose: () => void;
  children?: ReactNode;
}

export function DrawerHeader({ title, subtitle, closeLabel, onClose, children }: HeaderProps) {
  return (
    <div className="flex shrink-0 items-center justify-between gap-2 border-b border-amber-900/30 px-3 py-2.5 sm:px-4 sm:py-3">
      <div className="min-w-0">
        <h2 className="truncate text-base font-bold text-amber-100">{title}</h2>
        {subtitle && <p className="truncate font-sans text-[11px] text-amber-200/50">{subtitle}</p>}
      </div>
      <div className="flex shrink-0 items-center gap-1.5 font-sans">
        {children}
        <ActionButton icon={IconClose} label={closeLabel} tone="ghost" labels="never" onClick={onClose} />
      </div>
    </div>
  );
}