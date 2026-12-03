import type { BookOption } from '../../../hooks/export/useExportBooks';
import { fieldClass } from '../../../utils/export/exportStyles';

type Props = {
  books: BookOption[];
  value: number | null;
  onChange: (bookId: string) => void;
};

/** Jusqu'à 4 romans : des choix directement visibles. Au-delà : une liste déroulante. */
export function BookPicker({ books, value, onChange }: Props) {
  if (books.length > 4) {
    return (
      <>
        <label htmlFor="export-book" className="sr-only">
          Roman à exporter
        </label>
        <select id="export-book" value={value ?? ''} onChange={(event) => onChange(event.target.value)} className={fieldClass}>
          {books.map((item) => (
            <option key={item.id} value={item.id}>
              {item.title}
            </option>
          ))}
        </select>
      </>
    );
  }

  return (
    <div role="radiogroup" aria-label="Roman à exporter" className="grid gap-2">
      {books.map((item) => {
        const active = item.id === value;
        return (
          <button
            key={item.id}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(String(item.id))}
            className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-3 text-left transition ${
              active
                ? 'border-amber-600 bg-amber-900/50 text-amber-50'
                : 'border-amber-900/30 bg-neutral-900 text-amber-200 hover:border-amber-700/60'
            }`}
          >
            <span
              aria-hidden="true"
              className={`flex size-4 shrink-0 items-center justify-center rounded-full border ${
                active ? 'border-amber-500' : 'border-amber-900/60'
              }`}
            >
              {active && <span className="size-2 rounded-full bg-amber-500" />}
            </span>
            <span className="min-w-0 flex-1 truncate font-medium">{item.title}</span>
          </button>
        );
      })}
    </div>
  );
}