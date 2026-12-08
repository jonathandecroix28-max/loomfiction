import { useState } from 'react';
import type { BookResponse } from '../../../types/book';
import type { CategoryResponse } from '../../../types/category';
import type { IdeaResponse } from '../../../types/idea';
import type { SheetResponse } from '../../../types/sheet';
import { attachIdeasToSheet, bookOfSheet, foldText } from '../sheetLinks';
import { IconBooks, IconClose, IconSearch } from '../../../components/icons';

interface AttachToSheetPanelProps {
  idea: IdeaResponse;
  sheets: SheetResponse[];
  categories: CategoryResponse[];
  books: BookResponse[];
  cardsBySheet: Map<number, IdeaResponse[]>;
  onClose: () => void;
  onAttached: () => void | Promise<void>;
}

export function AttachToSheetPanel({
  idea,
  sheets,
  categories,
  books,
  cardsBySheet,
  onClose,
  onAttached,
}: AttachToSheetPanelProps) {
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const categoryOf = (id: number) => categories.find((c) => c.id === id);
  const bookTitle = (id: number | null) => (id == null ? null : books.find((b) => b.id === id)?.title ?? null);
  const ideaCategory = categoryOf(idea.categoryId);
  const accentColor = ideaCategory?.color || '#d97706';

  const q = foldText(query.trim());
  const rows = sheets
    .filter((sheet) => !q || foldText(sheet.name).includes(q))
    .sort(
      (a, b) =>
        Number(b.categoryId === idea.categoryId) - Number(a.categoryId === idea.categoryId) ||
        a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }),
    );

  const selected = sheets.find((sheet) => sheet.id === selectedId) ?? null;
  const selectedCards = selected ? cardsBySheet.get(selected.id) ?? [] : [];
  const sheetBook = selected ? bookOfSheet(selectedCards) : null;

  const effects: string[] = [];
  if (selected) {
    if (selected.categoryId !== idea.categoryId) {
      effects.push(
        `Fil : « ${categoryOf(idea.categoryId)?.name ?? '—'} » → « ${categoryOf(selected.categoryId)?.name ?? '—'} ».`,
      );
    }
    if (sheetBook != null && sheetBook !== idea.bookId) {
      const from = bookTitle(idea.bookId);
      effects.push(
        `Chaîne : ${from ? `« ${from} » → ` : ''}« ${bookTitle(sheetBook) ?? '—'} ».`,
      );
    }
  }

  const confirm = async () => {
    if (!selected || busy) return;
    setBusy(true);
    setError('');
    try {
      await attachIdeasToSheet(selected, selectedCards, [idea]);
      await onAttached();
      onClose();
    } catch (err) {
      console.error('Erreur lors du rattachement à la fiche :', err);
      setError('Impossible de rattacher cette note.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <aside
      aria-label="Rattacher la note à une fiche"
      className="relative space-y-3.5 overflow-hidden rounded-r-2xl rounded-l-md border border-amber-800/35 border-l-4 bg-neutral-950/95 p-4 font-sans text-amber-50 shadow-xl sm:p-5"
      style={{
        borderLeftColor: accentColor,
        backgroundImage: `linear-gradient(90deg, color-mix(in srgb, ${accentColor} 9%, transparent) 0%, transparent 45%)`,
      }}
    >
      <div className="flex items-start justify-between gap-2 border-b border-amber-900/30 pb-3">
        <div className="min-w-0">
          <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-amber-300/55">
            Intégrer dans la trame
          </p>
          <h3 className="truncate font-serif text-base font-bold text-amber-100">
            Rattacher « {idea.name} »
          </h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          disabled={busy}
          aria-label="Fermer le rattachement"
          className="cursor-pointer rounded-lg p-1.5 text-amber-200/60 transition hover:bg-neutral-900 hover:text-amber-100"
        >
          <IconClose className="size-4" aria-hidden="true" />
        </button>
      </div>

      {sheets.length > 4 && (
        <div className="relative">
          <IconSearch
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-amber-200/40"
            aria-hidden="true"
          />
          <input
            type="text"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Filtrer les fiches…"
            className="w-full rounded-xl border border-amber-900/40 bg-neutral-900 py-2 pl-9 pr-3 font-serif text-xs text-amber-100 placeholder:text-amber-200/35 focus:border-amber-500 focus:outline-none"
          />
        </div>
      )}

      <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
        {rows.length === 0 ? (
          <p className="py-5 text-center font-serif text-xs text-amber-200/50">Aucune fiche ne correspond.</p>
        ) : (
          rows.map((sheet) => {
            const category = categoryOf(sheet.categoryId);
            const cards = cardsBySheet.get(sheet.id) ?? [];
            const book = bookTitle(bookOfSheet(cards));
            const active = sheet.id === selectedId;

            return (
              <button
                key={sheet.id}
                type="button"
                aria-pressed={active}
                onClick={() => setSelectedId(sheet.id)}
                className={`w-full cursor-pointer rounded-r-xl rounded-l-md border border-l-4 px-3.5 py-2.5 text-left transition ${
                  active
                    ? 'border-amber-600 bg-amber-950/65 text-amber-50'
                    : 'border-amber-900/25 bg-neutral-900/80 text-amber-200 hover:border-amber-700/50'
                }`}
                style={{ borderLeftColor: category?.color ?? '#b45309' }}
              >
                <div className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate font-serif text-sm font-semibold">
                    {sheet.name}
                  </span>
                  {sheet.categoryId === idea.categoryId && (
                    <span className="shrink-0 rounded-full border border-amber-800/40 bg-amber-950 px-2 py-0.5 font-mono text-[10px] text-amber-300">
                      Même fil
                    </span>
                  )}
                </div>
                <p className="mt-0.5 truncate text-[11px] text-amber-200/50">
                  <span className="inline-flex items-center gap-1">
                    {category?.name ?? '—'} ·
                    <IconBooks className="size-3" aria-hidden="true" />
                    {book ?? 'Sans roman'} · {cards.length} {cards.length > 1 ? 'duites' : 'duite'}
                  </span>
                </p>
              </button>
            );
          })
        )}
      </div>

      {effects.length > 0 && (
        <ul className="space-y-1 rounded-xl border border-amber-900/30 bg-neutral-900/70 px-3.5 py-2.5 text-xs text-amber-200/80">
          {effects.map((line) => (
            <li key={line}>• {line}</li>
          ))}
        </ul>
      )}

      {error && <p className="text-xs text-red-300">{error}</p>}

      <div className="flex justify-end gap-2 border-t border-amber-900/30 pt-3">
        <button
          type="button"
          onClick={onClose}
          disabled={busy}
          className="cursor-pointer rounded-xl px-4 py-2 text-xs font-medium text-amber-200/70 transition hover:bg-neutral-900"
        >
          Annuler
        </button>
        <button
          type="button"
          onClick={() => void confirm()}
          disabled={!selected || busy}
          className="cursor-pointer rounded-xl border border-amber-600 bg-amber-700 px-4 py-2 text-xs font-semibold text-amber-50 shadow-md transition hover:bg-amber-600 disabled:cursor-not-allowed disabled:opacity-45"
        >
          {busy ? 'Rattachement…' : 'Tisser dans la fiche'}
        </button>
      </div>
    </aside>
  );
}

export default AttachToSheetPanel;