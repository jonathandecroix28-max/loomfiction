import type { Status } from '../../hooks/export/useExportActions';

export function StatusBanner({ status }: { status: Status }) {
  if (!status) return null;
  const ok = status.type === 'ok';
  const tone = ok
    ? 'border-emerald-900/30 bg-emerald-950/30 text-emerald-300'
    : 'border-red-900/40 bg-red-950/30 text-red-200';
  return (
    <div role="status" className={`flex items-start gap-2 rounded-xl border px-4 py-3 font-sans text-sm ${tone}`}>
      <span aria-hidden="true" className="mt-px font-bold">
        {ok ? '✓' : '!'}
      </span>
      <span className="min-w-0">{status.text}</span>
    </div>
  );
}