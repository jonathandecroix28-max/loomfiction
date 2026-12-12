import { useEffect, useRef, useState } from 'react';
import type { BookResponse } from '../../../types/book';
import {
  IconSheet,
  IconIdea,
  IconLayers,
  IconAdd,
  IconImport,
  IconExport,
  IconBack,
  IconChevronDown,
} from '../../../components/icons';
import type { BookFilter } from '../hooks/useIdeasFilters';
import { ActionButton } from './ActionButton';

export type DrawerMode = 'none' | 'sheets' | 'notes' | 'categories' | 'import';

interface Props {
  books: BookResponse[];
  selectedBookId: BookFilter;
  scopeTitle: string;
  sheetCountOf: (bookId: number) => number;
  orphanCount: number;
  onBookChange: (value: BookFilter) => void;
  onBack: () => void;
  drawer: DrawerMode;
  onToggleDrawer: (target: Exclude<DrawerMode, 'none'>) => void;
  sheetsCount: number;
  notesCount: number;
  categoriesCount: number;
  canImport: boolean;
  canExport: boolean;
  onNewSheet: () => void;
  onNewNote: () => void;
  onOpenCompose: () => void;
  onExport: () => void;
}

const MINI_BTN =
  'flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-amber-900/40 bg-neutral-900 text-amber-200/80 transition hover:bg-neutral-800 hover:text-amber-100';

function useDismiss<T extends HTMLElement>(open: boolean, onClose: () => void) {
  const ref = useRef<T>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  });
  return ref;
}

function ScopeSwitcher({
  books,
  value,
  title,
  sheetCountOf,
  orphanCount,
  onChange,
}: {
  books: BookResponse[];
  value: BookFilter;
  title: string;
  sheetCountOf: (bookId: number) => number;
  orphanCount: number;
  onChange: (value: BookFilter) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useDismiss<HTMLDivElement>(open, () => setOpen(false));

  const options: { value: BookFilter; label: string; count?: number }[] = [
    { value: 'all', label: 'Tous les romans' },
    ...books.map((b) => ({ value: b.id as BookFilter, label: b.title, count: sheetCountOf(b.id) })),
    { value: null, label: 'Sans roman', count: orphanCount },
  ];

  return (
    <div ref={ref} className="relative min-w-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="Changer de roman"
        className="flex min-h-9 max-w-full cursor-pointer items-center gap-1.5 rounded-xl border border-amber-900/40 bg-neutral-900 px-3 font-sans text-sm font-medium text-amber-100 transition hover:bg-neutral-800"
      >
        <span className="truncate">{title}</span>
        <IconChevronDown className={`size-4 shrink-0 transition ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>

      {open && (
        <ul
          role="listbox"
          className="absolute left-0 top-full z-30 mt-1 max-h-[60dvh] w-64 max-w-[calc(100vw-1.5rem)] overflow-y-auto rounded-xl border border-amber-900/40 bg-neutral-950 p-1 font-sans shadow-2xl"
        >
          {options.map((o) => {
            const selected = o.value === value;
            return (
              <li key={String(o.value)} role="option" aria-selected={selected}>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onChange(o.value);
                  }}
                  className={`flex min-h-10 w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-3 text-left text-sm ${
                    selected ? 'bg-amber-700/30 text-amber-50' : 'text-amber-200/80 hover:bg-neutral-800'
                  }`}
                >
                  <span className="truncate">{o.label}</span>
                  {o.count != null && (
                    <span className="shrink-0 text-xs tabular-nums text-amber-300/60">{o.count}</span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/** Menu « ⋯ » mobile : Importer / Exporter, pour ne pas encombrer la rangée. */
function MoreMenu({
  canExport,
  onImport,
  onExport,
}: {
  canExport: boolean;
  onImport: () => void;
  onExport: () => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useDismiss<HTMLDivElement>(open, () => setOpen(false));
  const item =
    'flex min-h-10 w-full cursor-pointer items-center gap-2 rounded-lg px-3 text-left text-sm text-amber-200/80 hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-40';

  return (
    <div ref={ref} className="relative sm:hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Plus d’actions"
        aria-expanded={open}
        className={MINI_BTN}
      >
        ⋯
      </button>
      {open && (
        <div className="absolute right-0 top-full z-30 mt-1 w-44 rounded-xl border border-amber-900/40 bg-neutral-950 p-1 font-sans shadow-2xl">
          <button
            type="button"
            className={item}
            onClick={() => {
              setOpen(false);
              onImport();
            }}
          >
            <IconImport className="size-4" aria-hidden="true" /> Importer
          </button>
          <button
            type="button"
            className={item}
            disabled={!canExport}
            onClick={() => {
              setOpen(false);
              onExport();
            }}
          >
            <IconExport className="size-4" aria-hidden="true" /> Exporter
          </button>
        </div>
      )}
    </div>
  );
}

export function IdeasHeader({
  books,
  selectedBookId,
  scopeTitle,
  sheetCountOf,
  orphanCount,
  onBookChange,
  onBack,
  drawer,
  onToggleDrawer,
  sheetsCount,
  notesCount,
  categoriesCount,
  canImport,
  canExport,
  onNewSheet,
  onNewNote,
  onOpenCompose,
  onExport,
}: Props) {
  const toggles = [
    { target: 'sheets', icon: IconSheet, label: 'Fiches', count: sheetsCount },
    { target: 'notes', icon: IconIdea, label: 'Notes libres', count: notesCount },
    { target: 'categories', icon: IconLayers, label: 'Fils', count: categoriesCount },
  ] as const;

  return (
    <header className="z-20 shrink-0 border-b border-amber-900/35 bg-neutral-950/90 px-3 py-2 backdrop-blur-xs sm:px-6 sm:py-2.5">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onBack}
          aria-label="Retour aux romans"
          title="Retour aux romans"
          className={MINI_BTN}
        >
          <IconBack className="size-4" aria-hidden="true" />
        </button>

        {/* Titre de page : desktop uniquement */}
        <div className="hidden min-w-0 sm:block">
          <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-amber-300/60">
            Métier à tisser · Fiction
          </p>
          <h1 className="truncate font-display text-xl font-bold text-amber-100">Toile des fiches</h1>
        </div>

        <ScopeSwitcher
          books={books}
          value={selectedBookId}
          title={scopeTitle}
          sheetCountOf={sheetCountOf}
          orphanCount={orphanCount}
          onChange={onBookChange}
        />

        <div className="ml-auto flex items-center gap-1.5 font-sans">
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

          {/* Mobile : un seul « + » qui ouvre la saisie rapide */}
          <button
            type="button"
            onClick={onOpenCompose}
            aria-label="Ajouter une fiche, une idée ou une catégorie"
            className={`${MINI_BTN} sm:hidden !border-amber-600 !bg-amber-700 !text-amber-50`}
          >
            <IconAdd className="size-4" aria-hidden="true" />
          </button>
          {canImport && <MoreMenu canExport={canExport} onImport={() => onToggleDrawer('import')} onExport={onExport} />}

          {/* Desktop : boutons complets */}
          <div className="hidden items-center gap-1.5 sm:flex">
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
            {canImport && <ActionButton icon={IconExport} label="Exporter" disabled={!canExport} onClick={onExport} />}
          </div>
        </div>
      </div>
    </header>
  );
}