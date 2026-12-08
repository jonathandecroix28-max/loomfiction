import { useEffect, useRef, useState } from 'react';
import type { MouseEvent } from 'react';
import type { IdeaResponse, IdeaStatus } from '../../../types/idea';
import type { SheetResponse } from '../../../types/sheet';
import {
  IconAttach,
  IconBook,
  IconChevronDown,
  IconClock,
  IconDelete,
  IconDone,
  IconEdit,
  IconHistory,
  IconLayers,
} from '../../../components/icons';
import { htmlToPlainText } from '../../../utils/versions/sanitizeHtml';
import { ActionButton } from './ActionButton';
import { MentionTextarea } from './MentionTextarea';

export interface IdeaDirectPatch {
  name: string;
  description: string;
  status?: IdeaStatus;
}

interface IdeaCardProps {
  idea: IdeaResponse & { bookTitle?: string; sheetName?: string };
  sheets?: SheetResponse[];
  color?: string;
  categoryName?: string;
  onEdit: (idea: IdeaResponse) => void;
  onDelete: (id: number, e: MouseEvent) => void;
  onVersions?: (idea: IdeaResponse) => void;
  onAttach?: (idea: IdeaResponse) => void;
  onDirectSave?: (ideaId: number, patch: IdeaDirectPatch) => Promise<void> | void;
}

const STATUS: Record<IdeaStatus, { label: string; className: string }> = {
  draft: { label: 'Brin brut', className: 'border-amber-900/40 bg-neutral-800/80 text-amber-200/75' },
  'in-progress': { label: 'En cours de tissage', className: 'border-amber-700/50 bg-amber-900/40 text-amber-300' },
  integrated: { label: 'Tissée', className: 'border-emerald-800/50 bg-emerald-950/60 text-emerald-300' },
};

type SaveState = 'idle' | 'saving' | 'saved' | 'error';

const countWords = (text: string) => (text.trim() ? text.trim().split(/\s+/).length : 0);

export function IdeaCard({
  idea,
  sheets = [],
  color = '#d97706',
  categoryName,
  onEdit,
  onDelete,
  onVersions,
  onAttach,
  onDirectSave,
}: IdeaCardProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const resetTimer = useRef<number | undefined>(undefined);

  const editableText = htmlToPlainText(idea.description ?? '', { mentions: 'at' });
  const readText = htmlToPlainText(idea.description ?? '');

  const [titleValue, setTitleValue] = useState(idea.name);
  const [bodyValue, setBodyValue] = useState(editableText);
  const [synced, setSynced] = useState({ name: idea.name, body: editableText });

  if (synced.name !== idea.name || synced.body !== editableText) {
    if (titleValue === synced.name) setTitleValue(idea.name);
    if (bodyValue === synced.body) setBodyValue(editableText);
    setSynced({ name: idea.name, body: editableText });
  }

  useEffect(() => () => window.clearTimeout(resetTimer.current), []);

  const status = STATUS[idea.status || 'draft'];
  const isLong = readText.length > 180;

  const commit = async (nextStatus?: IdeaStatus) => {
    if (!onDirectSave || saveState === 'saving') return;
    const cleanTitle = titleValue.trim() || idea.name;
    const unchanged = cleanTitle === idea.name && bodyValue === editableText && !nextStatus;
    if (unchanged) return;

    setSaveState('saving');
    try {
      await onDirectSave(idea.id, { name: cleanTitle, description: bodyValue, status: nextStatus });
      setSaveState('saved');
    } catch {
      setSaveState('error');
    }
    window.clearTimeout(resetTimer.current);
    resetTimer.current = window.setTimeout(() => setSaveState('idle'), 2400);
  };

  return (
    <article
      className="group relative flex flex-col overflow-hidden rounded-2xl border border-l-4 border-amber-900/30 bg-[#231915]/95 shadow-lg transition-all duration-200 focus-within:border-amber-600/60 hover:border-amber-700/50"
      style={{ borderLeftColor: color }}
    >
      <div className="space-y-3 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {onDirectSave ? (
            <select
              value={idea.status || 'draft'}
              onChange={(e) => void commit(e.target.value as IdeaStatus)}
              aria-label="Statut de la note"
              className={`cursor-pointer rounded-full border px-2.5 py-1 font-sans text-xs font-medium focus:outline-none focus:ring-1 focus:ring-amber-500 ${status.className}`}
            >
              {(Object.keys(STATUS) as IdeaStatus[]).map((key) => (
                <option key={key} value={key} className="bg-neutral-900 text-amber-100">
                  {STATUS[key].label}
                </option>
              ))}
            </select>
          ) : (
            <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 font-sans text-xs font-medium ${status.className}`}>
              {status.label}
            </span>
          )}

          <div className="flex flex-wrap items-center gap-1.5">
            {categoryName && (
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-900/30 bg-neutral-900/70 px-2.5 py-0.5 font-sans text-xs text-amber-200/70">
                <span className="size-2 rounded-full" style={{ backgroundColor: color }} aria-hidden="true" />
                {categoryName}
              </span>
            )}
            {idea.sheetName && (
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-800/40 bg-emerald-950/50 px-2.5 py-0.5 font-sans text-xs text-emerald-200/90">
                <IconLayers className="size-3.5 shrink-0 text-emerald-400" aria-hidden="true" />
                {idea.sheetName}
              </span>
            )}
            {idea.bookTitle && (
              <span className="inline-flex max-w-full items-center gap-1 rounded-full border border-amber-900/30 bg-neutral-900/70 px-2.5 py-0.5 font-sans text-xs text-amber-200/60">
                <IconBook className="size-3.5 shrink-0 text-amber-500/70" aria-hidden="true" />
                <span className="truncate">{idea.bookTitle}</span>
              </span>
            )}
          </div>
        </div>

        {onDirectSave ? (
          <>
            <input
              type="text"
              value={titleValue}
              onChange={(e) => setTitleValue(e.target.value)}
              onBlur={() => void commit()}
              aria-label="Titre de la note"
              placeholder="Titre du brin…"
              className="w-full rounded-lg border border-transparent bg-transparent px-1 py-0.5 font-display text-lg font-bold text-amber-100 transition placeholder:text-amber-200/25 hover:border-amber-900/40 focus:border-amber-500 focus:bg-neutral-950/70 focus:px-2 focus:outline-none"
            />
            <MentionTextarea
              value={bodyValue}
              onChange={setBodyValue}
              onBlur={() => void commit()}
              sheets={sheets}
              rows={isExpanded ? 9 : 4}
              ariaLabel="Contenu de la note"
              placeholder="Écrire directement ici… (@ pour relier une fiche)"
              className="w-full resize-y rounded-lg border border-amber-900/25 bg-neutral-950/50 px-3 py-2 font-serif text-base leading-relaxed text-amber-200/90 placeholder:text-amber-200/25 focus:border-amber-500 focus:bg-neutral-950 focus:outline-none sm:text-sm"
            />
            <div className="flex items-center justify-between gap-2 font-sans text-[11px] text-amber-200/45">
              <span className="tabular-nums">{countWords(bodyValue)} mots</span>
              <span aria-live="polite" className="inline-flex items-center gap-1">
                {saveState === 'saving' && 'Enregistrement…'}
                {saveState === 'saved' && (
                  <>
                    <IconDone className="size-3.5 text-emerald-400" aria-hidden="true" />
                    <span className="text-emerald-300/90">Enregistré</span>
                  </>
                )}
                {saveState === 'error' && <span className="text-red-300">Échec de l’enregistrement</span>}
              </span>
              <button
                type="button"
                onClick={() => setIsExpanded((v) => !v)}
                className="inline-flex min-h-8 cursor-pointer items-center gap-1 text-amber-300/80 hover:text-amber-200"
              >
                {isExpanded ? 'Réduire' : 'Agrandir'}
                <IconChevronDown className={`size-3.5 transition-transform ${isExpanded ? 'rotate-180' : ''}`} aria-hidden="true" />
              </button>
            </div>
          </>
        ) : (
          <>
            <h3 className="font-display text-lg font-bold text-amber-100 transition-colors group-hover:text-amber-300">
              {idea.name}
            </h3>
            {readText ? (
              <div>
                <p
                  className={`whitespace-pre-line font-serif text-sm leading-relaxed text-amber-200/75 ${
                    !isExpanded && isLong ? 'line-clamp-3' : ''
                  }`}
                >
                  {readText}
                </p>
                {isLong && (
                  <button
                    type="button"
                    onClick={() => setIsExpanded((v) => !v)}
                    className="mt-1.5 inline-flex min-h-8 cursor-pointer items-center gap-1 font-sans text-xs font-medium text-amber-400 hover:text-amber-300"
                  >
                    {isExpanded ? 'Voir moins' : 'Lire la suite'}
                    <IconChevronDown className={`size-3.5 transition-transform ${isExpanded ? 'rotate-180' : ''}`} aria-hidden="true" />
                  </button>
                )}
              </div>
            ) : (
              <p className="font-serif text-sm italic text-amber-200/30">Aucune description…</p>
            )}
          </>
        )}
      </div>

      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-amber-900/20 bg-neutral-950/30 px-3 py-2 font-sans sm:px-4">
        <span className="inline-flex items-center gap-1 text-xs text-amber-200/40">
          <IconClock className="size-3.5 shrink-0" aria-hidden="true" />
          {new Date(idea.createdAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })}
        </span>

        <div className="flex items-center gap-1">
          {onAttach && (
            <ActionButton icon={IconAttach} label="Rattacher à une fiche" tone="ghost" onClick={() => onAttach(idea)} />
          )}
          {onVersions && (
            <ActionButton icon={IconHistory} label="Versions" tone="ghost" onClick={() => onVersions(idea)} />
          )}
          <ActionButton
            icon={IconEdit}
            label={`Modifier ${idea.name}`}
            tone="ghost"
            labels="never"
            title="Ouvrir dans la feuille d’écriture"
            onClick={() => onEdit(idea)}
          />
          <ActionButton
            icon={IconDelete}
            label={`Supprimer ${idea.name}`}
            tone="danger"
            labels="never"
            onClick={(e) => onDelete(idea.id, e)}
          />
        </div>
      </div>
    </article>
  );
}