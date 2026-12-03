import { EXPORT_FORMATS, type ExportFormat } from '../../services/exportService';

export function FormatPicker({ value, onChange }: { value: ExportFormat; onChange: (f: ExportFormat) => void }) {
  return (
    <div role="radiogroup" aria-label="Format d’export" className="grid grid-cols-2 gap-2 sm:gap-3">
      {EXPORT_FORMATS.map((item) => {
        const active = value === item.key;
        return (
          <button
            key={item.key}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(item.key)}
            className={`cursor-pointer rounded-xl border p-3 text-left transition ${
              active
                ? 'border-amber-600 bg-amber-900/50 text-amber-50 shadow-[0_0_0_1px_var(--c-a600)]'
                : 'border-amber-900/30 bg-neutral-900 text-amber-200 hover:border-amber-700/60'
            }`}
          >
            <div className="flex items-center gap-2 text-sm font-semibold sm:text-base">
              <span aria-hidden="true" className="text-lg">
                {item.icon}
              </span>
              {item.label}
              {active && (
                <span aria-hidden="true" className="ml-auto text-xs text-amber-300">
                  ✓
                </span>
              )}
            </div>
            <p className="mt-1 font-sans text-[11px] leading-snug text-amber-200/55 sm:text-xs">{item.hint}</p>
          </button>
        );
      })}
    </div>
  );
}