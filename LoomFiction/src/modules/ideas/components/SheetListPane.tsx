import type { ReactNode } from 'react';
import type { SheetResponse } from '../../../types/sheet';
import type { IdeaResponse } from '../../../types/idea';
import type { BookResponse } from '../../../types/book';
import type { CategoryResponse } from '../../../types/category';
import { IconAdd, IconZap, IconExternal, IconSearch } from '../../../components/icons';
import { SheetCard } from '../../sheets/components/SheetCard';
import { NewSheetInline } from '../../sheets/components/NewSheetInline';
import { bookOfSheet } from '../../sheets/sheetLinks';
import type { CategoryFilter } from '../hooks/useIdeasFilters';
import { plural } from '../utils/sheetText';
import { ActionButton } from './ActionButton';
import { DrawerHeader } from './Drawer';
import { SheetSwipeRow } from './SheetSwipeRow';
import { SCROLL_AREA } from './styles';

interface Props {
  sheetsCount: number;
  filteredSheets: SheetResponse[];
  freeIdeasCount: number;
  categories: CategoryResponse[];
  books: BookResponse[];
  cardsBySheet: Map<number, IdeaResponse[]>;
  search: string;
  onSearch: (value: string) => void;
  selectedCategoryId: CategoryFilter;
  onSelectCategory: (id: CategoryFilter) => void;
  newSheetCategory: CategoryResponse | null;
  onChangeNewSheetCategory: (category: CategoryResponse | null) => void;
  onStartNewSheet: () => void;
  onOpenSheet: (id: number, sheet?: SheetResponse) => void;
  onOpenFullPage: (sheet: SheetResponse) => void;
  onVersionSheet: (sheet: SheetResponse) => void;
  onDeleteSheet: (sheet: SheetResponse) => void;
  onAttach: (sheet: SheetResponse) => void;
  detecting: boolean;
  onDetectAll: () => void;
  onClose: () => void;
  attachPanel?: ReactNode;
}

const chip = (active: boolean) =>
  `inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-[11px] sm:min-h-0 sm:py-1 ${
    active
      ? 'border-amber-600 bg-amber-700 text-amber-50'
      : 'border-amber-900/35 bg-neutral-900 text-amber-200/70 hover:bg-neutral-800'
  }`;

export function SheetListPane({
  sheetsCount,
  filteredSheets,
  freeIdeasCount,
  categories,
  books,
  cardsBySheet,
  search,
  onSearch,
  selectedCategoryId,
  onSelectCategory,
  newSheetCategory,
  onChangeNewSheetCategory,
  onStartNewSheet,
  onOpenSheet,
  onOpenFullPage,
  onVersionSheet,
  onDeleteSheet,
  onAttach,
  detecting,
  onDetectAll,
  onClose,
  attachPanel,
}: Props) {
  return (
    <>
      <DrawerHeader
        title="Fiches tissées"
        subtitle={`${plural(filteredSheets.length, 'fiche')} · ${plural(freeIdeasCount, 'note libre')}`}
        closeLabel="Fermer la liste des fiches"
        onClose={onClose}
      >
        {sheetsCount >= 2 && (
          <ActionButton
            icon={IconZap}
            label={detecting ? 'Analyse…' : 'Détecter les mentions'}
            tone="accent"
            disabled={detecting}
            title="Détecter les mentions entre toutes les fiches"
            onClick={onDetectAll}
          />
        )}
        {!newSheetCategory && categories.length > 0 && (
          <ActionButton icon={IconAdd} label="Fiche" tone="primary" onClick={onStartNewSheet} />
        )}
      </DrawerHeader>

      <div className="shrink-0 space-y-2 border-b border-amber-900/25 p-3 font-sans">
        <div className="relative">
          <IconSearch className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-amber-200/40" aria-hidden="true" />
          <input
            type="search"
            value={search}
            onChange={(e) => onSearch(e.target.value)}
            placeholder="Rechercher une fiche ou une duite…"
            aria-label="Rechercher une fiche ou une duite"
            className="w-full rounded-xl border border-amber-900/40 bg-neutral-900 py-2 pl-9 pr-3 text-base text-amber-100 placeholder:text-amber-200/35 focus:outline-none focus:ring-1 focus:ring-amber-500 sm:text-xs"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button type="button" onClick={() => onSelectCategory('all')} className={chip(selectedCategoryId === 'all')}>
            Tous les fils
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => onSelectCategory(selectedCategoryId === cat.id ? 'all' : cat.id)}
              className={chip(selectedCategoryId === cat.id)}
            >
              <span className="size-2 rounded-full" style={{ backgroundColor: cat.color || '#d97706' }} />
              {cat.name}
            </button>
          ))}
        </div>
      </div>

      <div className={`${SCROLL_AREA} space-y-2.5 p-3`}>
        {attachPanel}

        {newSheetCategory && (
          <NewSheetInline
            category={newSheetCategory}
            categories={categories}
            onChangeCategory={onChangeNewSheetCategory}
            onCancel={() => onChangeNewSheetCategory(null)}
            onCreated={(sheet) => {
              onChangeNewSheetCategory(null);
              onOpenSheet(sheet.id, sheet);
            }}
          />
        )}

        {filteredSheets.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-amber-900/35 p-6 text-center">
            <p className="mb-3 text-xs text-amber-200/60">Aucune fiche ne correspond aux filtres.</p>
            <ActionButton icon={IconAdd} label="Nouvelle fiche" tone="primary" labels="always" onClick={onStartNewSheet} />
          </div>
        ) : (
          filteredSheets.map((sheet) => {
            const cards = cardsBySheet.get(sheet.id) ?? [];
            const cat = categories.find((c) => c.id === sheet.categoryId);
            const bookId = bookOfSheet(cards);
            const bookLabel =
              bookId == null ? 'Sans roman' : books.find((b) => b.id === bookId)?.title ?? 'Roman inconnu';

            return (
              <div key={sheet.id} className="space-y-1">
                <SheetSwipeRow
                  sheet={sheet}
                  onOpenFullPage={onOpenFullPage}
                  onVersion={onVersionSheet}
                  onDelete={onDeleteSheet}
                >
                  <SheetCard
                    sheet={sheet}
                    color={cat?.color || '#d97706'}
                    total={cards.length}
                    filled={cards.filter((card) => card.description?.trim()).length}
                    bookTitle={bookLabel}
                    onSelect={(clicked) => onOpenSheet(clicked.id, clicked)}
                    onAttach={() => onAttach(sheet)}
                  />
                </SheetSwipeRow>
                <div className="flex justify-end px-1 font-sans">
                  <button
                    type="button"
                    onClick={() => onOpenFullPage(sheet)}
                    className="inline-flex min-h-9 cursor-pointer items-center gap-1 text-[11px] text-amber-300/75 hover:text-amber-100 sm:min-h-0"
                  >
                    Ouvrir en page complète
                    <IconExternal className="size-3" aria-hidden="true" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </>
  );
}