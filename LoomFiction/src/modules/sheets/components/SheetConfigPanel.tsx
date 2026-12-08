import { useState, useEffect } from 'react';
import { offlineSheetService } from '../../../services/offlineSheetService';
import { offlineBookService } from '../../../services/offlineBookService';
import { offlineIdeaService } from '../../../services/offlineIdeaService';
import { useCategories } from '../../categories/hooks/useCategories';
import type { SheetResponse } from '../../../types/sheet';
import type { BookResponse } from '../../../types/book';
import type { IdeaResponse, IdeaStatus } from '../../../types/idea';
import { useToast } from '../../../components/feedback/FeedbackProvider';
import { notifyDataChanged } from '../../../hooks/useDataChanged';
import { IconClose } from '../../../components/icons';
import { bookOfSheet, toUpsert } from '../sheetLinks';

interface SheetConfigPanelProps {
  sheet: SheetResponse;
  cards: IdeaResponse[];
  onClose: () => void;
  onSuccess: () => void;
}

export function SheetConfigPanel({ sheet, cards, onClose, onSuccess }: SheetConfigPanelProps) {
  const toast = useToast();
  const { categories } = useCategories();

  const [books, setBooks] = useState<BookResponse[]>([]);
  const [name, setName] = useState(sheet.name);
  const [categoryId, setCategoryId] = useState(sheet.categoryId);
  const [selectedBookId, setSelectedBookId] = useState<string>(() => {
    const currentBookId = bookOfSheet(cards);
    return currentBookId !== null ? String(currentBookId) : 'none';
  });
  const [status, setStatus] = useState<IdeaStatus>(cards[0]?.status || 'draft');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setName(sheet.name);
    setCategoryId(sheet.categoryId);
    const currentBookId = bookOfSheet(cards);
    setSelectedBookId(currentBookId !== null ? String(currentBookId) : 'none');
    setStatus(cards[0]?.status || 'draft');
  }, [sheet, cards]);

  useEffect(() => {
    void offlineBookService
      .getAll()
      .then((booksData) => setBooks(booksData || []))
      .catch((err) => console.error('Erreur chargement romans :', err));
  }, []);

  const activeCat = categories.find((c) => c.id === categoryId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || saving) return;
    setSaving(true);

    try {
      await offlineSheetService.update(sheet.id, {
        name: name.trim(),
        categoryId,
      });

      const newBookId = selectedBookId === 'none' ? null : Number(selectedBookId);

      if (cards.length > 0) {
        for (const card of cards) {
          await offlineIdeaService.update(card.id, {
            ...toUpsert(card),
            categoryId,
            bookId: newBookId,
            status,
          });
        }
      } else {
        await offlineIdeaService.create({
          name: 'Duite principale',
          description: '',
          categoryId,
          sheetId: sheet.id,
          bookId: newBookId,
          status,
          sortOrder: 0,
        });
      }

      notifyDataChanged('sheet-page');
      toast.success('Métier de la fiche mis à jour');
      onSuccess();
      onClose();
    } catch (err) {
      console.error('Erreur lors de la mise à jour de la fiche :', err);
      toast.error('Impossible de modifier la fiche.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section
      aria-label="Réglages de la fiche"
      className="relative overflow-hidden rounded-r-2xl rounded-l-md border border-amber-800/35 border-l-4 bg-neutral-950/90 p-5 text-[#fcf9f2] shadow-xl"
      style={{
        borderLeftColor: activeCat?.color || '#d97706',
        backgroundImage: `linear-gradient(90deg, color-mix(in srgb, ${activeCat?.color || '#d97706'} 9%, transparent) 0%, transparent 45%)`,
      }}
    >
      <div className="mb-4 flex items-center justify-between border-b border-amber-900/30 pb-3">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-amber-300/55">
            Réglages du métier
          </p>
          <h2 className="font-serif text-lg font-bold text-amber-100">Configuration de la fiche</h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer la configuration"
          className="cursor-pointer rounded-lg p-1.5 text-amber-200/60 transition hover:bg-amber-900/30 hover:text-amber-100"
        >
          <IconClose className="size-4" />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="grid gap-3.5 font-sans sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className="mb-1 block font-mono text-[10px] uppercase tracking-[0.18em] text-amber-200/60">
            Nom de la fiche
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full rounded-xl border border-amber-900/40 bg-neutral-900 px-3.5 py-2 font-serif text-sm text-amber-100 focus:border-amber-500 focus:outline-none"
            required
          />
        </div>

        <div>
          <label className="mb-1 block font-mono text-[10px] uppercase tracking-[0.18em] text-amber-200/60">
            Chaîne (roman)
          </label>
          <select
            value={selectedBookId}
            onChange={(e) => setSelectedBookId(e.target.value)}
            className="w-full cursor-pointer rounded-xl border border-amber-900/40 bg-neutral-900 px-3 py-2 font-serif text-sm text-amber-100 focus:border-amber-500 focus:outline-none"
          >
            <option value="none">Non rattaché à un roman</option>
            {books.map((book) => (
              <option key={book.id} value={book.id}>
                {book.title}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block font-mono text-[10px] uppercase tracking-[0.18em] text-amber-200/60">
            Fil (catégorie)
          </label>
          <select
            value={categoryId}
            onChange={(e) => setCategoryId(Number(e.target.value))}
            className="w-full cursor-pointer rounded-xl border border-amber-900/40 bg-neutral-900 px-3 py-2 font-serif text-sm text-amber-100 focus:border-amber-500 focus:outline-none"
          >
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>
        </div>

        <div className="sm:col-span-2">
          <label className="mb-1 block font-mono text-[10px] uppercase tracking-[0.18em] text-amber-200/60">
            État du tissage
          </label>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as IdeaStatus)}
            className="w-full cursor-pointer rounded-xl border border-amber-900/40 bg-neutral-900 px-3 py-2 font-serif text-sm text-amber-100 focus:border-amber-500 focus:outline-none"
          >
            <option value="draft">Brouillon</option>
            <option value="in-progress">En cours</option>
            <option value="integrated">Intégré</option>
          </select>
        </div>

        <div className="flex justify-end gap-2 pt-2 sm:col-span-2">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-xl border border-amber-900/30 bg-neutral-900 px-4 py-2 text-xs font-medium text-amber-200 transition hover:bg-neutral-800"
          >
            Fermer
          </button>
          <button
            type="submit"
            disabled={saving}
            className="cursor-pointer rounded-xl border border-amber-600 bg-amber-700 px-4 py-2 text-xs font-semibold text-amber-50 shadow-md transition hover:bg-amber-600 disabled:opacity-50"
          >
            {saving ? 'Enregistrement…' : 'Appliquer'}
          </button>
        </div>
      </form>
    </section>
  );
}

export default SheetConfigPanel;