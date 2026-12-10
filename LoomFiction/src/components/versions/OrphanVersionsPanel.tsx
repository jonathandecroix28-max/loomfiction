import { useState } from 'react';
import type { BookResponse } from '../../types/book';
import type { CategoryResponse } from '../../types/category';
import type { RestoreOptions } from '../../services/versionRestoreService';
import { daysLeft, ORPHAN_RETENTION_DAYS, type OrphanGroup, type OrphanLedger } from '../../utils/versions/orphanVersions';

interface Props {
  groups: OrphanGroup[];
  ledger: OrphanLedger;
  books: BookResponse[];
  categories: CategoryResponse[];
  /** Renvoie true si la restauration a réussi (le formulaire se referme alors). */
  onRestore: (group: OrphanGroup, options: RestoreOptions) => Promise<boolean>;
  onDiscard: (group: OrphanGroup) => Promise<void>;
  /** Roman présélectionné dans le formulaire (ex. le roman dont on regarde le graphe). */
  defaultBookId?: number | null;
}

const KIND_LABEL: Record<OrphanGroup['kind'], string> = {
  chapter: 'Chapitre',
  idea: 'Idée',
  sheet: 'Fiche',
};

const formatDate = (iso: string) => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
};

const fieldClass =
  'w-full rounded-lg border border-amber-900/30 bg-neutral-900 px-2.5 py-1.5 text-sm text-amber-100 focus:outline-none focus:ring-1 focus:ring-amber-500 cursor-pointer';
const buttonClass =
  'rounded-lg border px-3 py-1.5 text-xs font-sans font-medium transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-50';

/** Les parents (chapitres, idées, fiches) supprimés dont il reste des versions, avec leur compte à rebours. */
export function OrphanVersionsPanel({ groups, ledger, books, categories, onRestore, onDiscard, defaultBookId = null }: Props) {
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [bookId, setBookId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const sortedBooks = [...books].sort((a, b) => a.title.localeCompare(b.title, 'fr', { sensitivity: 'base' }));

  const openForm = (group: OrphanGroup) => {
    setOpenKey(group.key);
    setBookId(defaultBookId != null ? String(defaultBookId) : '');
    setCategoryId(group.kind === 'sheet' ? String(group.latest.cards[0]?.categoryId ?? '') : '');
  };

  const canSubmit = (group: OrphanGroup) => {
    if (group.kind === 'chapter') return bookId !== '';
    return categoryId !== '';
  };

  const submit = async (group: OrphanGroup) => {
    setBusyKey(group.key);
    try {
      const ok = await onRestore(group, {
        bookId: bookId ? Number(bookId) : null,
        categoryId: categoryId ? Number(categoryId) : null,
      });
      if (ok) setOpenKey(null);
    } finally {
      setBusyKey(null);
    }
  };

  const discard = async (group: OrphanGroup) => {
    setBusyKey(group.key);
    try {
      await onDiscard(group);
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <section className="rounded-2xl sm:rounded-3xl border border-amber-800/40 bg-amber-950/20 p-3 sm:p-5 shadow-xl space-y-3">
      <div>
        <p className="text-[11px] sm:text-xs uppercase tracking-[0.28em] text-amber-300/60 mb-1">Parents disparus</p>
        <h2 className="text-lg sm:text-xl font-bold text-amber-100">
          {groups.length} {groups.length > 1 ? 'éléments supprimés' : 'élément supprimé'} dont il reste des versions
        </h2>
        <p className="mt-1 text-sm text-amber-200/55">
          Vous pouvez recréer l’élément à partir de sa dernière version. Sans action de votre part, ces versions sont
          supprimées automatiquement {ORPHAN_RETENTION_DAYS} jours après avoir été repérées sans parent.
        </p>
      </div>

      <ul className="space-y-2">
        {groups.map((group) => {
          const remaining = daysLeft(ledger[group.key]);
          const busy = busyKey === group.key;
          const isOpen = openKey === group.key;
          const urgent = remaining <= 3;

          return (
            <li key={group.key} className="rounded-xl border border-amber-900/25 bg-neutral-950/60 p-3 font-sans">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-serif text-base font-semibold text-amber-100">
                    <span className="mr-2 rounded-full border border-amber-900/30 bg-neutral-900 px-2 py-0.5 font-sans text-[10px] uppercase tracking-wider text-amber-200/70">
                      {KIND_LABEL[group.kind]}
                    </span>
                    {group.title}
                  </p>
                  <p className="mt-1 text-xs text-amber-200/55">
                    {group.versions.length} {group.versions.length > 1 ? 'versions' : 'version'} · dernière : v
                    {group.latest.versionNumber} ({formatDate(group.latest.updatedAt)}) ·{' '}
                    <span className={urgent ? 'text-red-300' : undefined}>
                      {remaining === 0 ? 'suppression imminente' : `suppression dans ${remaining} j`}
                    </span>
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => (isOpen ? setOpenKey(null) : openForm(group))}
                    className={`${buttonClass} border-amber-700/50 bg-amber-900/30 text-amber-100 hover:bg-amber-900/50`}
                  >
                    {isOpen ? 'Annuler' : 'Restaurer'}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void discard(group)}
                    className={`${buttonClass} border-red-900/40 bg-red-950/30 text-red-200 hover:bg-red-950/60`}
                  >
                    Supprimer
                  </button>
                </div>
              </div>

              {isOpen && (
                <div className="mt-3 space-y-3 border-t border-amber-900/20 pt-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    {group.kind !== 'sheet' && (
                      <label className="block text-xs text-amber-200/60">
                        Roman{group.kind === 'chapter' ? ' (obligatoire)' : ' (facultatif)'}
                        <select value={bookId} onChange={(e) => setBookId(e.target.value)} className={`${fieldClass} mt-1`}>
                          <option value="">{group.kind === 'chapter' ? 'Choisir un roman…' : 'Carnet global (aucun roman)'}</option>
                          {sortedBooks.map((book) => (
                            <option key={book.id} value={String(book.id)}>
                              {book.title}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}

                    {group.kind !== 'chapter' && (
                      <label className="block text-xs text-amber-200/60">
                        Catégorie (obligatoire)
                        <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className={`${fieldClass} mt-1`}>
                          <option value="">Choisir une catégorie…</option>
                          {categories.map((category) => (
                            <option key={category.id} value={String(category.id)}>
                              {category.name}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                  </div>

                  <p className="text-xs text-amber-200/50">
                    {group.kind === 'chapter' &&
                      'Le chapitre est recréé avec le titre et le contenu de sa dernière version ; toutes ses versions lui sont rattachées.'}
                    {group.kind === 'idea' &&
                      'L’idée est recréée avec le nom et la description de sa dernière version ; toutes ses versions lui sont rattachées.'}
                    {group.kind === 'sheet' &&
                      `La fiche est recréée avec ses ${group.latest.cards.length} carte(s) de la dernière version (les cartes encore existantes sont simplement rattachées).`}
                  </p>

                  <button
                    type="button"
                    disabled={busy || !canSubmit(group)}
                    onClick={() => void submit(group)}
                    className={`${buttonClass} border-amber-600/60 bg-amber-700/40 text-amber-50 hover:bg-amber-700/60`}
                  >
                    {busy ? 'Restauration…' : `Restaurer depuis la v${group.latest.versionNumber}`}
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}