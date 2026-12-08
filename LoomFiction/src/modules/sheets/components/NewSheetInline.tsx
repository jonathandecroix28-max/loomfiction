import { useState, type FormEvent } from 'react';
import type { CategoryResponse } from '../../../types/category';
import type { SheetResponse } from '../../../types/sheet';
import { createSheetFromTemplate, templateFor } from '../../../services/createSheetFromTemplate';
import { IconClose } from '../../../components/icons';

export interface NewSheetInlineProps {
  category: CategoryResponse | null;
  categories?: CategoryResponse[];
  onChangeCategory?: (category: CategoryResponse) => void;
  onCancel: () => void;
  onCreated: (sheet: SheetResponse) => void;
}

export function NewSheetInline({
  category,
  categories,
  onChangeCategory,
  onCancel,
  onCreated,
}: NewSheetInlineProps) {
  const [name, setName] = useState('');
  const [useTemplate, setUseTemplate] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (!category) return null;

  const titles = templateFor(category);
  const accent = category.color || '#d97706';

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim() || busy) return;

    setBusy(true);
    setError('');
    try {
      const sheet = await createSheetFromTemplate(category, name, useTemplate && titles.length > 0);
      setName('');
      onCreated(sheet);
    } catch (err) {
      console.error('Erreur lors de la création de la fiche :', err);
      setError('Impossible de tisser la fiche.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      onSubmit={submit}
      aria-label={`Nouvelle fiche dans ${category.name}`}
      className="relative overflow-hidden rounded-r-2xl rounded-l-md border border-amber-800/35 border-l-4 bg-neutral-950/95 p-4 font-sans text-amber-50 shadow-xl"
      style={{
        borderLeftColor: accent,
        backgroundImage: `linear-gradient(90deg, color-mix(in srgb, ${accent} 10%, transparent) 0%, transparent 50%)`,
      }}
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-amber-300/55">
            Monter une navette · {category.name}
          </p>
          <h3 className="font-serif text-base font-bold text-amber-100">Nouvelle fiche</h3>
        </div>
        <button
          type="button"
          onClick={onCancel}
          aria-label="Fermer la création de fiche"
          className="cursor-pointer rounded-lg p-1.5 text-amber-200/60 transition hover:bg-neutral-900 hover:text-amber-100"
        >
          <IconClose className="size-4" aria-hidden="true" />
        </button>
      </div>

      <div className="space-y-3">
        {categories && categories.length > 1 && onChangeCategory && (
          <select
            value={category.id}
            onChange={(e) => {
              const found = categories.find((c) => c.id === Number(e.target.value));
              if (found) onChangeCategory(found);
            }}
            aria-label="Fil de catégorie"
            className="w-full cursor-pointer rounded-xl border border-amber-900/40 bg-neutral-900 px-3 py-1.5 font-serif text-xs text-amber-100 focus:border-amber-500 focus:outline-none"
          >
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                Fil · {cat.name}
              </option>
            ))}
          </select>
        )}

        <input
          type="text"
          value={name}
          autoFocus
          required
          onChange={(event) => setName(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Escape') onCancel();
          }}
          placeholder="Ex: Elara, Port-Sombre, l’Épée de cendre…"
          className="w-full rounded-xl border border-amber-900/40 bg-neutral-900 px-3.5 py-2 font-serif text-sm text-amber-100 placeholder:text-amber-200/35 focus:border-amber-500 focus:outline-none"
        />

        {titles.length > 0 ? (
          <div className="space-y-1.5">
            <label className="flex cursor-pointer items-center gap-2 text-xs text-amber-200/80">
              <input
                type="checkbox"
                checked={useTemplate}
                onChange={(event) => setUseTemplate(event.target.checked)}
                className="accent-amber-600"
              />
              Pré-tisser les duites types ({titles.length})
            </label>
            {useTemplate && (
              <div className="flex flex-wrap gap-1">
                {titles.map((title) => (
                  <span
                    key={title}
                    className="rounded-md border border-amber-900/35 bg-neutral-900/90 px-2 py-0.5 font-mono text-[10px] text-amber-200/70"
                  >
                    {title}
                  </span>
                ))}
              </div>
            )}
          </div>
        ) : (
          <p className="text-[11px] text-amber-200/45">
            Aucune duite type définie : la trame démarrera vierge.
          </p>
        )}

        {error && <p className="text-xs text-red-300">{error}</p>}

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="cursor-pointer rounded-xl px-3.5 py-1.5 text-xs text-amber-200/70 transition hover:bg-neutral-900"
          >
            Annuler
          </button>
          <button
            type="submit"
            disabled={busy || !name.trim()}
            className="cursor-pointer rounded-xl border border-amber-600 bg-amber-700 px-4 py-1.5 text-xs font-semibold text-amber-50 transition hover:bg-amber-600 disabled:cursor-not-allowed disabled:opacity-45"
          >
            {busy ? 'Tissage…' : 'Créer sur place'}
          </button>
        </div>
      </div>
    </form>
  );
}

export default NewSheetInline;