import { useEffect } from 'react';
import type { FormEvent } from 'react';
import type { CategoryResponse } from '../../../types/category';
import {
  IconLayers,
  IconIdea,
  IconSheet,
  IconAdd,
  IconChevronDown,
  IconWrite,
} from '../../../components/icons';
import { CATEGORY_PALETTE, type QuickCompose, type QuickComposeKind } from '../hooks/useQuickCompose';
import { FIELD } from './styles';

interface Props {
  compose: QuickCompose;
  categories: CategoryResponse[];
  /** Feuille ouverte (mobile / tablette). */
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Barre visible en ligne sur desktop (false quand l'en-tête est masqué en mode immersif). */
  inline?: boolean;
}

const KINDS = [
  { value: 'category', label: 'Catégorie', icon: IconLayers },
  { value: 'idea', label: 'Idée', icon: IconIdea },
  { value: 'sheet', label: 'Fiche', icon: IconSheet },
] as const satisfies ReadonlyArray<{ value: QuickComposeKind; label: string; icon: unknown }>;

const TITLE_PLACEHOLDER: Record<QuickComposeKind, string> = {
  category: 'Nom de la nouvelle catégorie (ex : Personnages, Lieux…)',
  sheet: 'Titre de la fiche à créer directement…',
  idea: 'Titre de l’idée ou de la note rapide…',
};

const SUBMIT_LABEL: Record<QuickComposeKind, string> = {
  category: 'Catégorie',
  sheet: 'Fiche',
  idea: 'Idée',
};

export function QuickComposeBar({ compose, categories, open, onOpenChange, inline = true }: Props) {
  const { kind } = compose;

  useEffect(() => {
    if (open) compose.focusTitle();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Sur mobile, la feuille se referme après l'ajout (sinon elle masquerait le tiroir de la fiche créée).
  const handleSubmit = async (e?: FormEvent) => {
    await compose.submit(e);
    onOpenChange(false);
  };

  return (
    <>
      {open && (
        <div
          className="fixed inset-0 z-40 bg-black/50 lg:hidden"
          onClick={() => onOpenChange(false)}
          aria-hidden="true"
        />
      )}

      <section
        aria-label="Saisie rapide directe"
        className={`font-sans ${
          open
            ? 'fixed inset-x-0 bottom-0 z-50 rounded-t-2xl border-t border-amber-900/40 bg-[#221814] px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-2xl'
            : 'hidden'
        } lg:static lg:z-20 lg:shrink-0 lg:rounded-none lg:border-0 lg:border-b lg:border-amber-900/30 lg:bg-[#221814]/95 lg:px-6 lg:py-2 lg:shadow-none ${
          inline ? 'lg:block' : 'lg:hidden'
        }`}
      >
        <div className="mb-2 flex items-center justify-between text-xs font-medium text-amber-200/80 lg:hidden">
          <span className="inline-flex items-center gap-2">
            <IconWrite className="size-4" aria-hidden="true" />
            Saisie rapide
          </span>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            aria-label="Fermer"
            className="flex size-9 cursor-pointer items-center justify-center rounded-lg text-amber-200/70 hover:text-amber-100"
          >
            <IconChevronDown className="size-4" aria-hidden="true" />
          </button>
        </div>

        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="mx-auto flex max-w-6xl flex-col gap-2 lg:flex-row lg:items-center"
        >
          <div className="grid shrink-0 grid-cols-3 gap-1 rounded-xl border border-amber-900/40 bg-neutral-950 p-0.5 text-xs lg:flex">
            {KINDS.map(({ value, label, icon: Icon }) => (
              <button
                key={value}
                type="button"
                onClick={() => compose.setKind(value)}
                aria-pressed={kind === value}
                className={`inline-flex min-h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2.5 font-medium transition lg:min-h-0 lg:py-1 ${
                  kind === value ? 'bg-amber-700 text-amber-50' : 'text-amber-200/70 hover:text-amber-100'
                }`}
              >
                <Icon className="size-3.5" aria-hidden="true" />
                {label}
              </button>
            ))}
          </div>

          <input
            ref={compose.titleInputRef}
            type="text"
            value={compose.title}
            onChange={(e) => compose.setTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.metaKey && !e.ctrlKey && kind === 'category') {
                e.preventDefault();
                void handleSubmit();
              }
            }}
            placeholder={TITLE_PLACEHOLDER[kind]}
            aria-label="Titre"
            className={`${FIELD} lg:w-64`}
          />

          {kind === 'category' ? (
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Couleur de la catégorie">
              {CATEGORY_PALETTE.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => compose.setColor(hex)}
                  aria-label={`Couleur ${hex}`}
                  aria-pressed={compose.color === hex}
                  className={`size-7 cursor-pointer rounded-full border transition lg:size-5 ${
                    compose.color === hex
                      ? 'scale-110 border-amber-100 ring-1 ring-amber-300'
                      : 'border-transparent opacity-75 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          ) : (
            <>
              <input
                type="text"
                value={compose.body}
                onChange={(e) => compose.setBody(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                    e.preventDefault();
                    void handleSubmit();
                  }
                }}
                placeholder={
                  kind === 'sheet'
                    ? 'Première note ou contenu initial (optionnel)…'
                    : 'Écrire l’idée directement (Ctrl/Cmd + Entrée pour valider)…'
                }
                aria-label="Contenu"
                className={`${FIELD} lg:flex-1`}
              />

              {categories.length > 0 && (
                <select
                  value={compose.categoryId === '' ? '' : String(compose.categoryId)}
                  onChange={(e) => compose.setCategoryId(e.target.value === '' ? '' : Number(e.target.value))}
                  aria-label="Catégorie de destination"
                  className={`${FIELD} cursor-pointer lg:w-auto`}
                >
                  {categories.map((cat) => (
                    <option key={cat.id} value={String(cat.id)}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              )}
            </>
          )}

          <button
            type="submit"
            disabled={!compose.canSubmit || compose.saving}
            className="inline-flex min-h-10 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-amber-600 bg-amber-700 px-3.5 text-xs font-semibold text-amber-50 transition hover:bg-amber-600 disabled:cursor-not-allowed disabled:opacity-40 lg:min-h-0 lg:py-1.5"
          >
            <IconAdd className="size-4" aria-hidden="true" />
            {compose.saving ? 'Ajout…' : SUBMIT_LABEL[kind]}
          </button>
        </form>
      </section>
    </>
  );
}