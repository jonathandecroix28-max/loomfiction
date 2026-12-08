import { useEffect, useMemo, useState } from 'react';
import { offlineBookService } from '../../../services/offlineBookService';
import { offlineCategoryService } from '../../../services/offlineCategoryService';
import { offlineIdeaService } from '../../../services/offlineIdeaService';
import type { BookResponse } from '../../../types/book';
import type { CategoryResponse } from '../../../types/category';
import type { IdeaResponse } from '../../../types/idea';
import type { SheetResponse } from '../../../types/sheet';
import { attachIdeasToSheet, foldText } from '../sheetLinks';
import { excerpt as formatExcerpt } from '../../../utils/versions/sanitizeHtml';
import { IconBooks, IconClose, IconSearch } from '../../../components/icons';

interface AttachNotesPanelProps {
  sheet: SheetResponse;
  cards: IdeaResponse[];
  onClose: () => void;
  onAttached: () => void | Promise<void>;
}

export function AttachNotesPanel({ sheet, cards, onClose, onAttached }: AttachNotesPanelProps) {
  const [notes, setNotes] = useState<IdeaResponse[]>([]);
  const [categories, setCategories] = useState<CategoryResponse[]>([]);
  const [books, setBooks] = useState<BookResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [sameCategory, setSameCategory] = useState(true);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    Promise.all([
      offlineIdeaService.getAll(),
      offlineCategoryService.getAll().catch(() => []),
      offlineBookService.getAll().catch(() => []),
    ])
      .then(([ideas, cats, bks]) => {
        if (cancelled) return;
        setNotes(
          (ideas ?? [])
            .filter((idea) => idea.sheetId == null)
            .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? '')),
        );
        setCategories(cats ?? []);
        setBooks(bks ?? []);
      })
      .catch((err) => {
        console.error('Erreur de chargement des notes :', err);
        if (!cancelled) setError('Impossible de charger les notes.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [sheet.id]);

  const q = foldText(query.trim());
  const visible = useMemo(
    () =>
      notes.filter(
        (note) =>
          (!sameCategory || note.categoryId === sheet.categoryId) &&
          (!q || foldText(`${note.name}\n${note.description ?? ''}`).includes(q)),
      ),
    [notes, sameCategory, sheet.categoryId, q],
  );

  const categoryOf = (id: number) => categories.find((c) => c.id === id);
  const bookTitle = (id: number | null) => (id == null ? null : books.find((b) => b.id === id)?.title ?? null);
  const activeCat = categoryOf(sheet.categoryId);

  const toggle = (id: number) =>
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const chosen = notes.filter((note) => selected.has(note.id));
  const otherCategory = chosen.filter((note) => note.categoryId !== sheet.categoryId).length;

  const confirm = async () => {
    if (chosen.length === 0 || busy) return;
    setBusy(true);
    setError('');
    try {
      await attachIdeasToSheet(sheet, cards, chosen);
      await onAttached();
      onClose();
    } catch (err) {
      console.error('Erreur lors du rattachement des notes :', err);
      setError('Impossible de rattacher ces notes.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <aside
      aria-label="Aspirer des notes libres dans la trame"
      className="flex flex-col rounded-r-2xl rounded-l-md border border-amber-800/35 border-l-4 bg-neutral-950/95 p-4 font-sans text-amber-50 shadow-xl sm:p-5"
      style={{
        borderLeftColor: activeCat?.color || '#d97706',
        backgroundImage: `linear-gradient(90deg, color-mix(in srgb, ${activeCat?.color || '#d97706'} 9%, transparent) 0%, transparent 45%)`,
      }}
    >
      <div className="mb-3 flex items-start justify-between gap-2 border-b border-amber-900/30 pb-3">
        <div className="min-w-0">
          <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-amber-300/55">
            Tisser des notes libres
          </p>
          <h3 className="truncate font-serif text-base font-bold text-amber-100">
            Rattacher à « {sheet.name} »
          </h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer le panneau de notes"
          className="cursor-pointer rounded-lg p-1.5 text-amber-200/60 transition hover:bg-neutral-900 hover:text-amber-100"
        >
          <IconClose className="size-4" aria-hidden="true" />
        </button>
      </div>

      <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative min-w-0 flex-1">
          <IconSearch
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-amber-200/40"
            aria-hidden="true"
          />
          <input
            type="text"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Filtrer les notes libres…"
            className="w-full rounded-xl border border-amber-900/40 bg-neutral-900 py-2 pl-9 pr-3 font-serif text-xs text-amber-100 placeholder:text-amber-200/35 focus:border-amber-500 focus:outline-none"
          />
        </div>
        <label className="flex shrink-0 cursor-pointer items-center gap-2 text-xs text-amber-200/80">
          <input
            type="checkbox"
            checked={sameCategory}
            onChange={(event) => setSameCategory(event.target.checked)}
            className="accent-amber-600"
          />
          Même fil
        </label>
      </div>

      <div className="max-h-64 space-y-1.5 overflow-y-auto pr-1">
        {loading ? (
          <p className="py-5 text-center font-serif text-xs text-amber-200/50">Chargement des notes…</p>
        ) : visible.length === 0 ? (
          <p className="py-5 text-center font-serif text-xs text-amber-200/50">
            {notes.length === 0 ? 'Aucune note libre disponible.' : 'Aucune note ne correspond au filtre.'}
          </p>
        ) : (
          visible.map((note) => {
            const active = selected.has(note.id);
            const category = categoryOf(note.categoryId);
            const book = bookTitle(note.bookId);
            const preview = note.description ? formatExcerpt(note.description, 100) : '';

            return (
              <label
                key={note.id}
                className={`flex cursor-pointer items-start gap-2.5 rounded-xl border px-3 py-2.5 transition ${
                  active
                    ? 'border-amber-600 bg-amber-950/60'
                    : 'border-amber-900/25 bg-neutral-900/80 hover:border-amber-700/50'
                }`}
              >
                <input
                  type="checkbox"
                  checked={active}
                  onChange={() => toggle(note.id)}
                  className="mt-1 accent-amber-600"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-serif text-sm font-semibold text-amber-100">{note.name}</p>
                  {preview && (
                    <p className="mt-0.5 line-clamp-2 text-xs text-amber-200/60">{preview}</p>
                  )}
                  <p className="mt-1 flex flex-wrap items-center gap-x-2 text-[11px] text-amber-200/50">
                    <span className="inline-flex items-center gap-1">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: category?.color ?? '#b45309' }}
                      />
                      {category?.name ?? '—'}
                    </span>
                    {book && (
                      <span className="inline-flex items-center gap-1">
                        <IconBooks className="size-3 shrink-0" aria-hidden="true" />
                        {book}
                      </span>
                    )}
                  </p>
                </div>
              </label>
            );
          })
        )}
      </div>

      {otherCategory > 0 && (
        <p className="mt-3 rounded-xl border border-amber-900/30 bg-neutral-900/70 px-3 py-2 text-xs text-amber-200/80">
          {otherCategory} {otherCategory > 1 ? 'notes prendront' : 'note prendra'} le fil de « {sheet.name} ».
        </p>
      )}

      {error && <p className="mt-2 text-xs text-red-300">{error}</p>}

      <div className="mt-4 flex justify-end gap-2 border-t border-amber-900/30 pt-3">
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
          disabled={chosen.length === 0 || busy}
          className="cursor-pointer rounded-xl border border-amber-600 bg-amber-700 px-4 py-2 text-xs font-semibold text-amber-50 shadow-md transition hover:bg-amber-600 disabled:cursor-not-allowed disabled:opacity-45"
        >
          {busy ? 'Tissage…' : chosen.length > 0 ? `Tisser (${chosen.length})` : 'Tisser'}
        </button>
      </div>
    </aside>
  );
}

export default AttachNotesPanel;