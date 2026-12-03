import type { ReactNode } from 'react';

export function StepCard({
  step,
  title,
  hint,
  aside,
  children,
}: {
  step: number;
  title: string;
  hint?: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="ld-sheet ld-sheet-neutral" aria-labelledby={`export-step-${step}`}>
      <header className="flex items-start gap-3 px-4 pt-4 sm:px-5">
        <span className="ld-vknot" aria-hidden="true">
          {step}
        </span>
        <div className="min-w-0 flex-1">
          <h2 id={`export-step-${step}`} className="font-serif text-lg font-bold leading-tight text-amber-100">
            {title}
          </h2>
          {hint && <p className="mt-0.5 font-sans text-xs text-amber-200/55">{hint}</p>}
        </div>
        {aside && <div className="shrink-0">{aside}</div>}
      </header>
      <div className="space-y-3 px-4 pb-4 pt-3 sm:px-5 sm:pb-5">{children}</div>
    </section>
  );
}