import type { CategoryResponse, CategoryUpsertRequest } from '../../../types/category';
import type { SheetResponse } from '../../../types/sheet';
import { IconAdd, IconSettings } from '../../../components/icons';
import { CategoryQuickAdd } from '../../categories/components/CategoryQuickAdd';
import type { CategoryFilter } from '../hooks/useIdeasFilters';
import { plural } from '../utils/sheetText';
import { ActionButton } from './ActionButton';
import { DrawerHeader, DrawerShell } from './Drawer';
import { SCROLL_AREA } from './styles';

interface Props {
  categories: CategoryResponse[];
  sheets: SheetResponse[];
  loading: boolean;
  selectedCategoryId: CategoryFilter;
  onSelectCategory: (id: CategoryFilter) => void;
  onCreateCategory: (data: CategoryUpsertRequest) => Promise<CategoryResponse[]>;
  onStartNewSheet: (category: CategoryResponse) => void;
  onManage: () => void;
  onClose: () => void;
}

export function CategoriesDrawer({
  categories,
  sheets,
  loading,
  selectedCategoryId,
  onSelectCategory,
  onCreateCategory,
  onStartNewSheet,
  onManage,
  onClose,
}: Props) {
  return (
    <DrawerShell label="Gestion des catégories" side="right" size="sm">
      <DrawerHeader
        title="Fils & catégories"
        subtitle="Créez un fil et montez une fiche dedans"
        closeLabel="Fermer les catégories"
        onClose={onClose}
      />

      <div className="shrink-0 border-b border-amber-900/25 bg-neutral-900/40 p-3">
        <CategoryQuickAdd existing={categories} onCreate={onCreateCategory} />
      </div>

      <div className={`${SCROLL_AREA} space-y-2 p-3 font-sans`}>
        {!loading && categories.length === 0 ? (
          <p className="py-6 text-center font-serif text-xs text-amber-200/50">Commencez par créer un fil ci-dessus.</p>
        ) : (
          categories.map((cat) => {
            const countSheets = sheets.filter((s) => s.categoryId === cat.id).length;
            const tplCount = cat.template?.filter((line) => line.trim()).length ?? 0;
            const selected = selectedCategoryId === cat.id;
            return (
              <div
                key={cat.id}
                className={`flex items-center justify-between gap-2 rounded-l-md rounded-r-xl border border-l-4 p-3 ${
                  selected ? 'border-amber-600/60 bg-amber-950/50' : 'border-amber-900/30 bg-neutral-900/75'
                }`}
                style={{ borderLeftColor: cat.color || '#d97706' }}
              >
                <button
                  type="button"
                  onClick={() => onSelectCategory(selected ? 'all' : cat.id)}
                  aria-pressed={selected}
                  className="min-h-10 min-w-0 flex-1 cursor-pointer text-left"
                >
                  <p className="truncate font-serif text-sm font-bold text-amber-100">{cat.name}</p>
                  <p className="mt-0.5 text-[11px] text-amber-200/50">
                    {plural(countSheets, 'fiche')}
                    {tplCount > 0 ? ` · ${plural(tplCount, 'duite type', 'duites types')}` : ''}
                  </p>
                </button>
                <ActionButton icon={IconAdd} label="Fiche" tone="accent" onClick={() => onStartNewSheet(cat)} />
              </div>
            );
          })
        )}
      </div>

      <div className="shrink-0 border-t border-amber-900/30 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] font-sans">
        <ActionButton
          icon={IconSettings}
          label="Gérer / supprimer les catégories…"
          labels="always"
          className="w-full"
          onClick={onManage}
        />
      </div>
    </DrawerShell>
  );
}