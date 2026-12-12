import { useMemo, useState } from 'react';
import type { CategoryResponse } from '../../../types/category';
import type { SheetResponse } from '../../../types/sheet';

interface Props {
  sheets: SheetResponse[];
  categories: CategoryResponse[];
  /** Fiches déjà placées sur l’arc ouvert. */
  placedIds: Set<number>;
  isLoading: boolean;
  onToggle: (sheetId: number) => void;
}

/** Liste des fiches existantes : cocher = placer sur l’arc, décocher = retirer du plan. */
export function SheetPicker({ sheets, categories, placedIds, isLoading, onToggle }: Props) {
  const [query, setQuery] = useState('');
  const [categoryId, setCategoryId] = useState<number | 'all'>('all');

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const visible = sheets.filter(
      (s) =>
        (categoryId === 'all' || s.categoryId === categoryId) && (!q || s.name.toLowerCase().includes(q)),
    );
    return categories
      .map((category) => ({
        category,
        items: visible.filter((s) => s.categoryId === category.id).sort((a, b) => a.name.localeCompare(b.name, 'fr')),
      }))
      .filter((g) => g.items.length > 0);
  }, [sheets, categories, query, categoryId]);

  const field =
    'rounded-lg border border-amber-900/40 bg-neutral-900 px-2.5 py-1.5 text-xs text-amber-50 outline-none focus:border-amber-500';

  return (
    <div className="space-y-3 font-sans text-amber-50">
      <p className="text-xs text-amber-200/60">
        Cochez les fiches à placer sur cet arc. Rien n’est copié : le graphe pointe vers la fiche existante.
      </p>
      <div className="flex gap-2">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Rechercher une fiche…"
          aria-label="Rechercher une fiche"
          className={`${field} min-w-0 flex-1`}
        />
        <select
          value={categoryId}
          onChange={(e) => setCategoryId(e.target.value === 'all' ? 'all' : Number(e.target.value))}
          aria-label="Filtrer par fil"
          className={field}
        >
          <option value="all">Tous les fils</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      <p className="text-[11px] text-amber-200/50">
        {placedIds.size} fiche{placedIds.size > 1 ? 's' : ''} placée{placedIds.size > 1 ? 's' : ''} sur cet arc
      </p>

      {isLoading && <p className="text-xs text-amber-200/60">Chargement des fiches…</p>}
      {!isLoading && groups.length === 0 && (
        <p className="rounded-xl border border-dashed border-amber-900/35 p-3 text-xs text-amber-200/55">
          {sheets.length === 0 ? 'Aucune fiche existante pour l’instant.' : 'Aucune fiche ne correspond.'}
        </p>
      )}

      {groups.map(({ category, items }) => (
        <section key={category.id} className="space-y-1.5">
          <h3 className="flex items-center gap-2 text-xs font-semibold text-amber-100">
            <span className="size-2.5 rounded-full" style={{ backgroundColor: category.color }} aria-hidden="true" />
            {category.name}
            <span className="ml-auto text-[11px] font-normal text-amber-200/50">{items.length}</span>
          </h3>
          <ul className="space-y-1">
            {items.map((sheet) => {
              const placed = placedIds.has(sheet.id);
              return (
                <li key={sheet.id}>
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={placed}
                    onClick={() => onToggle(sheet.id)}
                    className={`flex min-h-10 w-full cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-1.5 text-left text-sm transition ${
                      placed
                        ? 'border-amber-500 bg-amber-900/40 text-amber-50'
                        : 'border-amber-900/30 bg-neutral-900/60 text-amber-100/85 hover:bg-neutral-800'
                    }`}
                  >
                    <span
                      className={`grid size-4 shrink-0 place-items-center rounded border text-[10px] ${
                        placed ? 'border-amber-400 bg-amber-500 text-neutral-950' : 'border-amber-800/60'
                      }`}
                      aria-hidden="true"
                    >
                      {placed ? '✓' : ''}
                    </span>
                    <span className="min-w-0 flex-1 truncate">{sheet.name}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}