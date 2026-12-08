import { useState } from 'react';
import type { FormEvent } from 'react';
import { ARC_PALETTE } from '../../../types/arc';
import { IconClose, IconSave } from '../../../components/icons';
import { ActionButton } from '../../../components/ActionButton';

export interface ArcDraft {
  name: string;
  color: string;
  synopsis: string;
}

interface Props {
  mode: 'create' | 'edit';
  initial: ArcDraft;
  /** Couleurs déjà prises par d'autres arcs (indication visuelle). */
  usedColors: string[];
  onSubmit: (draft: ArcDraft) => Promise<void> | void;
  onCancel: () => void;
}

const FIELD =
  'w-full min-w-0 rounded-xl border border-amber-900/40 bg-neutral-900 px-3 py-2 font-serif text-base text-amber-100 placeholder:text-amber-200/35 focus:border-amber-500 focus:outline-none sm:text-sm';
const SYNOPSIS_MAX = 220;

/** Fenêtre flottante pour créer ou modifier un arc : nom, couleur, mini synopsis. */
export function ArcEditorPanel({ mode, initial, usedColors, onSubmit, onCancel }: Props) {
  const [draft, setDraft] = useState<ArcDraft>(initial);
  const [saving, setSaving] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!draft.name.trim() || saving) return;
    setSaving(true);
    try {
      await onSubmit({ ...draft, name: draft.name.trim() });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={(e) => void submit(e)}
      aria-label={mode === 'create' ? 'Nouvel arc' : 'Modifier l’arc'}
      className="absolute inset-x-2 bottom-2 z-20 max-h-[85%] space-y-3 overflow-y-auto rounded-2xl border border-amber-700/40 bg-neutral-950/95 p-4 font-sans shadow-2xl backdrop-blur-md sm:inset-x-auto sm:bottom-4 sm:left-4 sm:w-[28rem]"
    >
      <div className="flex items-center justify-between gap-2">
        <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-amber-300/60">
          {mode === 'create' ? 'Nouvel arc' : 'Modifier l’arc'}
        </p>
        <ActionButton icon={IconClose} label="Fermer" tone="ghost" labels="never" onClick={onCancel} />
      </div>

      <div>
        <label htmlFor="arc-name" className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-amber-200/55">
          Nom
        </label>
        <input
          id="arc-name"
          type="text"
          value={draft.name}
          onChange={(e) => setDraft({ ...draft, name: e.target.value })}
          placeholder="Le complot, La quête d’Aria, La romance…"
          maxLength={60}
          autoFocus
          required
          className={FIELD}
        />
      </div>

      <div>
        <label htmlFor="arc-synopsis" className="mb-1 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-amber-200/55">
          <span>Mini synopsis : où en est l’histoire ?</span>
          <span className="tabular-nums text-amber-200/40">
            {draft.synopsis.length}/{SYNOPSIS_MAX}
          </span>
        </label>
        <textarea
          id="arc-synopsis"
          value={draft.synopsis}
          onChange={(e) => setDraft({ ...draft, synopsis: e.target.value.slice(0, SYNOPSIS_MAX) })}
          rows={3}
          placeholder="Ce qui se passe en ce moment dans cet arc, en une ou deux phrases."
          className={`${FIELD} resize-none leading-relaxed`}
        />
      </div>

      <div>
        <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-amber-200/55">Couleur du fil</span>
        <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Couleur de l’arc">
          {ARC_PALETTE.map((hex) => (
            <button
              key={hex}
              type="button"
              role="radio"
              aria-checked={draft.color === hex}
              aria-label={`Couleur ${hex}${usedColors.includes(hex) ? ' (déjà utilisée)' : ''}`}
              onClick={() => setDraft({ ...draft, color: hex })}
              className={`size-8 cursor-pointer rounded-full border transition sm:size-6 ${
                draft.color === hex ? 'scale-110 border-amber-100 ring-1 ring-amber-300' : 'border-transparent opacity-75 hover:opacity-100'
              } ${usedColors.includes(hex) && draft.color !== hex ? 'opacity-40' : ''}`}
              style={{ backgroundColor: hex }}
            />
          ))}
        </div>
      </div>

      <div className="flex justify-end gap-2">
        <ActionButton icon={IconClose} label="Annuler" labels="always" onClick={onCancel} />
        <ActionButton
          type="submit"
          icon={IconSave}
          label={saving ? 'Enregistrement…' : mode === 'create' ? 'Créer l’arc' : 'Enregistrer'}
          tone="primary"
          labels="always"
          disabled={!draft.name.trim() || saving}
        />
      </div>
    </form>
  );
}