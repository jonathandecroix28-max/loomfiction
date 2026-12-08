import type { ReactNode } from 'react';

const WEAVE =
  '[background-image:repeating-linear-gradient(90deg,rgba(251,191,36,0.035)_0_1px,transparent_1px_7px),repeating-linear-gradient(0deg,rgba(251,191,36,0.03)_0_1px,transparent_1px_7px)]';

const DEFAULT_THREADS = ['#d97706', '#b45309', '#92400e', '#b45309', '#d97706'];

const WIDTHS = { md: 'max-w-4xl', lg: 'max-w-6xl' } as const;

interface ShellProps {
  children: ReactNode;
  width?: keyof typeof WIDTHS;
  threads?: string[];
  bottomSpace?: boolean;
}

export function PageShell({ children, width = 'lg', threads = DEFAULT_THREADS, bottomSpace = false }: ShellProps) {
  return (
    <div
      className={`min-h-[calc(100dvh-var(--nav-top,0px)-var(--nav-bottom,0px))] overflow-x-hidden bg-[#1c1411] font-sans text-[#fcf9f2] ${WEAVE}`}
    >
      <div aria-hidden="true" className="flex h-1.5">
        {threads.map((color, index) => (
          <span key={`${color}-${index}`} className="flex-1" style={{ backgroundColor: color }} />
        ))}
      </div>
      <div
        className={`mx-auto px-3 pt-5 sm:px-6 sm:pt-8 md:px-10 ${WIDTHS[width]} ${
          bottomSpace ? 'pb-36' : 'pb-[calc(var(--nav-bottom,0px)+2.5rem)]'
        }`}
      >
        {children}
      </div>
    </div>
  );
}

interface HeroProps {
  kicker?: string;
  title: string;
  subtitle?: ReactNode;
  badge?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
}

export function PageHero({ kicker, title, subtitle, badge, actions, children }: HeroProps) {
  return (
    <header className="relative mb-6 overflow-hidden rounded-3xl border border-amber-900/30 bg-neutral-950/70 p-5 shadow-xl sm:mb-8 sm:p-8">
      <div aria-hidden="true" className="pointer-events-none absolute right-0 top-0 size-32 rounded-bl-full bg-amber-600/5" />
      <div className="relative flex flex-col gap-5 md:flex-row md:items-center md:justify-between md:gap-6">
        <div className="min-w-0">
          {kicker && (
            <p className="mb-2 font-mono text-[10px] uppercase tracking-[0.22em] text-amber-300/60">{kicker}</p>
          )}
          {badge && <div className="mb-3">{badge}</div>}
          <h1 className="font-display text-3xl font-bold tracking-tight text-amber-100 sm:text-4xl md:text-5xl">{title}</h1>
          {subtitle && <p className="mt-2 max-w-xl font-serif text-base italic text-amber-200/70 sm:text-lg">{subtitle}</p>}
          {children}
        </div>
        {actions && <div className="flex shrink-0 flex-wrap items-center gap-2 font-sans">{actions}</div>}
      </div>
    </header>
  );
}

export function CountBadge({ children }: { children: ReactNode }) {
  return (
    <span className="inline-block rounded-full border border-amber-800/40 bg-amber-950 px-3 py-1 font-sans text-xs font-semibold uppercase tracking-wide text-amber-300">
      {children}
    </span>
  );
}

export function PageMessage({ children, tone = 'info' }: { children: ReactNode; tone?: 'info' | 'error' }) {
  return (
    <div className="flex min-h-[calc(100dvh-var(--nav-top,0px)-var(--nav-bottom,0px))] items-center justify-center bg-[#1c1411] px-6 text-center">
      <p
        className={
          tone === 'error'
            ? 'font-serif font-medium text-red-400'
            : 'animate-pulse font-serif text-lg italic text-amber-200/60'
        }
        role={tone === 'error' ? 'alert' : 'status'}
      >
        {children}
      </p>
    </div>
  );
}