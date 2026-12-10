import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import type { DraftArc, DraftChapter, DraftChapterKind } from '../../../types/draft';
import { ActionButton } from '../../../components/ActionButton';
import { IconBack, IconDelete, IconSave } from '../../../components/icons';
import { KIND_HINT, KIND_LABEL, KIND_ORDER, countWords, parseTarget, targetKeyOf } from '../utils/draftKinds';
import type { OfficialArcOption } from './DraftWorkspace';

export type DraftItemPatch = Partial<Pick<DraftChapter, 'arcId' | 'arcType' | 'kind' | 'title' | 'content'>>;
type Patch = DraftItemPatch;

interface Props {
  item: DraftChapter;
  draftArcs: DraftArc[];
  officialArcs: OfficialArcOption[];
  onUpdate: (id: number, patch: Patch) => Promise<DraftChapter | null>;
  onDelete: (id: number) => Promise<void>;
  /** Retour à la liste de l’atelier. */
  onBack: () => void;
  onClose: () => void;
}

const AUTOSAVE_MS = 800;

interface Values {
  title: string;
  content: string;
  kind: DraftChapterKind;
  target: string;
}

/** Différence entre l’élément enregistré et ce qui est saisi ; null si rien à enregistrer. */
function diff(item: DraftChapter, v: Values): Patch | null {
  const patch: Patch = {};
  const title = v.title.trim() || item.title;
  if (title !== item.title) patch.title = title;
  if (v.content !== (item.content ?? '')) patch.content = v.content;
  if (v.kind !== item.kind) patch.kind = v.kind;
  if (v.target !== targetKeyOf(item)) {
    const next = parseTarget(v.target);
    patch.arcId = next.arcId;
    patch.arcType = next.arcType;
  }
  return Object.keys(patch).length > 0 ? patch : null;
}

/**
 * Éditeur d’un élément brouillon. À monter avec `key={item.id}` : l’état local
 * est initialisé depuis l’élément, puis enregistré automatiquement.
 */
export function DraftItemEditor({ item, draftArcs, officialArcs, onUpdate, onDelete, onBack, onClose }: Props) {
  const [title, setTitle] = useState(item.title);
  const [content, setContent] = useState(item.content ?? '');
  const [kind, setKind] = useState<DraftChapterKind>(item.kind);
  const [target, setTarget] = useState(targetKeyOf(item));
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [deleteFailed, setDeleteFailed] = useState(false);

  const patch = diff(item, { title, content, kind, target });
  const patchKey = patch ? JSON.stringify(patch) : '';

  const deletedRef = useRef(false);
  const save = async () => {
    const next = diff(item, { title, content, kind, target });
    if (!next || deletedRef.current) return;
    setSaving(true);
    try {
      const saved = await onUpdate(item.id, next);
      setSaveFailed(saved === null);
    } catch (err) {
      console.error('Erreur enregistrement de l’élément brouillon :', err);
      setSaveFailed(true);
    } finally {
      setSaving(false);
    }
  };

  // Toujours la dernière version de `save` (valeurs saisies à jour) pour le minuteur et le démontage.
  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  });

  useEffect(() => {
    if (!patchKey) return;
    const timer = window.setTimeout(() => void saveRef.current(), AUTOSAVE_MS);
    return () => window.clearTimeout(timer);
  }, [patchKey]);

  // Rien ne se perd si on ferme ou change d’élément avant la fin du délai.
  useEffect(
    () => () => {
      void saveRef.current();
    },
    [],
  );

  const words = countWords(content);
  const failed = deleteFailed || (Boolean(patch) && saveFailed);
  const status = deleteFailed
    ? 'Suppression impossible'
    : saving
      ? 'Enregistrement…'
      : patch
        ? saveFailed
          ? 'Échec de l’enregistrement : Ctrl+S pour réessayer'
          : 'Modifications non enregistrées'
        : 'Enregistré';
  const statusTone = failed ? 'text-red-300' : patch || saving ? 'text-amber-300/80' : 'text-emerald-300/80';

  const onKeyDown = (event: KeyboardEvent) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
      event.preventDefault();
      void save();
    }
  };

  const handleDelete = async () => {
    deletedRef.current = true;
    try {
      await onDelete(item.id);
      onClose();
    } catch (err) {
      // La suppression a échoué : l’enregistrement automatique doit reprendre.
      console.error('Erreur suppression de l’élément brouillon :', err);
      deletedRef.current = false;
      setDeleteFailed(true);
      setConfirmDelete(false);
    }
  };

  const fieldClass =
    'rounded-lg border border-amber-900/40 bg-neutral-900 px-2.5 py-1.5 text-amber-50 outline-none focus:border-amber-500';

  return (
    <div className="flex min-h-full flex-col gap-3 font-sans text-amber-50" onKeyDown={onKeyDown}>
      <div className="flex items-center justify-between gap-2">
        <ActionButton icon={IconBack} label="Atelier" tone="ghost" onClick={onBack} />
        <p role="status" className={`text-[11px] ${statusTone}`}>
          {status}
        </p>
      </div>

      <div role="radiogroup" aria-label="Nature de l’élément" className="grid grid-cols-3 gap-1.5">
        {KIND_ORDER.map((k) => (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={kind === k}
            title={KIND_HINT[k]}
            onClick={() => setKind(k)}
            className={`min-h-9 cursor-pointer rounded-lg border px-2 text-xs transition ${
              kind === k
                ? 'border-amber-500 bg-amber-900/50 text-amber-50'
                : 'border-amber-900/35 bg-neutral-900/70 text-amber-200/70 hover:bg-neutral-800'
            }`}
          >
            {KIND_LABEL[k]}
          </button>
        ))}
      </div>
      <p className="-mt-1 text-[11px] text-amber-200/50">{KIND_HINT[kind]}</p>

      <input
        type="text"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        aria-label="Titre"
        placeholder="Titre…"
        className={`${fieldClass} font-display text-lg font-bold`}
      />

      <label className="flex flex-col gap-1 text-[11px] text-amber-200/60">
        Rangé dans
        <select
          value={target}
          onChange={(e) => setTarget(e.target.value)}
          className={`${fieldClass} text-xs text-amber-100`}
        >
          <option value="none">Aucun arc (libre)</option>
          {draftArcs.length > 0 && (
            <optgroup label="Arcs brouillons">
              {draftArcs.map((a) => (
                <option key={`d-${a.id}`} value={`draft:${a.id}`}>
                  {a.name}
                </option>
              ))}
            </optgroup>
          )}
          {officialArcs.length > 0 && (
            <optgroup label="Arcs officiels">
              {officialArcs.map((a) => (
                <option key={`o-${a.id}`} value={`official:${a.id}`}>
                  {a.name}
                </option>
              ))}
            </optgroup>
          )}
        </select>
      </label>

      <textarea
        value={content}
        onChange={(e) => setContent(e.target.value)}
        aria-label="Texte"
        placeholder={
          kind === 'idea'
            ? 'Notez l’idée, une réplique, un rebondissement…'
            : 'Écrivez ici. Tout est enregistré automatiquement.'
        }
        className={`${fieldClass} min-h-[45dvh] flex-1 resize-y font-serif text-base leading-relaxed`}
      />

      <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
        <p className="text-[11px] text-amber-200/50">
          {words} mot{words > 1 ? 's' : ''} · Ctrl+S pour enregistrer
        </p>
        <div className="flex items-center gap-1.5">
          {confirmDelete ? (
            <>
              <ActionButton icon={IconDelete} label="Confirmer la suppression" tone="danger" labels="always" onClick={() => void handleDelete()} />
              <ActionButton icon={IconBack} label="Annuler" tone="ghost" labels="always" onClick={() => setConfirmDelete(false)} />
            </>
          ) : (
            <>
              <ActionButton icon={IconDelete} label="Supprimer" tone="danger" labels="never" onClick={() => setConfirmDelete(true)} />
              <ActionButton icon={IconSave} label="Enregistrer" tone="accent" labels="always" disabled={!patch || saving} onClick={() => void save()} />
            </>
          )}
        </div>
      </div>
    </div>
  );
}