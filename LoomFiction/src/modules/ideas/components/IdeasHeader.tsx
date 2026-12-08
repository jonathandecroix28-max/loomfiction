import type { BookResponse } from '../../../types/book';
import {
  IconSheet,
  IconIdea,
  IconLayers,
  IconAdd,
  IconImport,
  IconExport,
} from '../../../components/icons';
import type { BookFilter } from '../hooks/useIdeasFilters';
import { ActionButton } from './ActionButton';

export type DrawerMode = 'none' | 'sheets' | 'notes' | 'categories' | 'import';

interface Props {
  books: BookResponse[];
  selectedBookId: BookFilter;
  onBookChange: (value: BookFilter) => void;
  drawer: DrawerMode;
  onToggleDrawer: (target: Exclude<DrawerMode, 'none'>) => void;
  sheetsCount: number;
  notesCount: number;
  categoriesCount: number;
  canImport: boolean;
  canExport: boolean;
  onNewSheet: () => void;
  onNewNote: () => void;
  onExport: () => void;
}

function BookSelect({
  books,
  value,
  onChange,
  className,
}: {
  books: BookResponse[];
  value: BookFilter;
  onChange: (value: BookFilter) => void;
  className: string;
}) {
  return (
    <select
      value={value === 'all' ? 'all' : value === null ? 'none' : String(value)}
      onChange={(e) => {
        const v = e.target.value;
        onChange(v === 'all' ? 'all' : v === 'none' ? null : Number(v));
      }}
      aria-label="Filtrer par roman"
      className={`cursor-pointer rounded-xl border border-amber-900/40 bg-neutral-900 px-3 py-2 font-sans text-base text-amber-100 focus:outline-none focus:ring-1 focus:ring-amber-500 sm:py-1.5 sm:text-xs ${className}`}
    >
      <option value="all">Tous les romans</option>
      <option value="none">Sans roman</option>
      {books.map((book) => (
        <option key={book.id} value={String(book.id)}>
          {book.title}
        </option>
      ))}
    </select>
  );
}

export function IdeasHeader({
  books,
  selectedBookId,
  onBookChange,
  drawer,
  onToggleDrawer,
  sheetsCount,
  notesCount,
  categoriesCount,
  canImport,
  canExport,
  onNewSheet,
  onNewNote,
  onExport,
}: Props) {
  const toggles = [
    { target: 'sheets', icon: IconSheet, label: 'Fiches', count: sheetsCount },
    { target: 'notes', icon: IconIdea, label: 'Notes libres', count: notesCount },
    { target: 'categories', icon: IconLayers, label: 'Fils', count: categoriesCount },
  ] as const;

  return (
    <header className="z-20 shrink-0 border-b border-amber-900/35 bg-neutral-950/90 px-3 py-2 backdrop-blur-xs sm:px-6 sm:py-2.5">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div className="flex min-w-0 items-center gap-3">
          <div className="min-w-0">
            <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-amber-300/60">
              Métier à tisser · Fiction
            </p>
            <h1 className="truncate font-display text-lg font-bold text-amber-100 sm:text-xl">Toile des fiches</h1>
          </div>
          {books.length > 0 && (
            <BookSelect books={books} value={selectedBookId} onChange={onBookChange} className="hidden sm:block" />
          )}
        </div>

        <div className="flex items-center gap-1.5 font-sans">
          {toggles.map(({ target, icon, label, count }) => (
            <ActionButton
              key={target}
              icon={icon}
              label={label}
              tone={drawer === target ? 'active' : 'secondary'}
              aria-pressed={drawer === target}
              title={`${label} (${count})`}
              suffix={<span className="hidden tabular-nums sm:inline">({count})</span>}
              onClick={() => onToggleDrawer(target)}
            />
          ))}

          <ActionButton icon={IconAdd} label="Fiche" tone="primary" onClick={onNewSheet} />
          <ActionButton icon={IconAdd} label="Note" tone="accent" onClick={onNewNote} />

          {canImport && (
            <ActionButton
              icon={IconImport}
              label="Importer"
              tone={drawer === 'import' ? 'active' : 'secondary'}
              aria-pressed={drawer === 'import'}
              onClick={() => onToggleDrawer('import')}
            />
          )}
          {canImport && (
            <ActionButton icon={IconExport} label="Exporter" disabled={!canExport} onClick={onExport} />
          )}
        </div>
      </div>

      {books.length > 0 && (
        <BookSelect books={books} value={selectedBookId} onChange={onBookChange} className="mt-2 w-full sm:hidden" />
      )}
    </header>
  );
}