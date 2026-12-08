import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import type { Editor } from '@tiptap/core';
import { useNavigate } from 'react-router-dom';
import type { IdeaResponse } from '../../../types/idea';
import type { SheetResponse } from '../../../types/sheet';
import { offlineSheetService } from '../../../services/offlineSheetService';
import { offlineIdeaService } from '../../../services/offlineIdeaService';
import { useLatestGetter } from '../../../hooks/useLatestGetter';
import { createSheetMentionExtension } from '../../editor/extensions/SheetMention';
import { setupMentionPopovers } from '../../editor/utils/setupMentionPopovers';
import { filterMentionableSheets, isSheetMentionable, type MentionScope } from '../../editor/utils/mentionScope';
import { htmlToText } from '../../../utils/versions/htmlText';
import { IconDelete, IconDown, IconEdit, IconUp } from '../../../components/icons';
import { ActionMenu } from './ActionMenu';
import { toUpsert } from '../sheetLinks';
import { useToast } from '../../../components/feedback/FeedbackProvider';
import { notifyDataChanged } from '../../../hooks/useDataChanged';

interface SheetCardItemProps {
  card: IdeaResponse;
  index: number;
  total: number;
  accentColor?: string;
  autoFocus?: boolean;
  onMove: (index: number, delta: -1 | 1) => void;
  onDelete: (card: IdeaResponse) => void;
  onSaveDescription: (card: IdeaResponse, description: string) => Promise<boolean>;
  onEditorChange?: (cardId: number, editor: Editor | null) => void;
  onCardUpdated: () => void;
  mentionScope: MentionScope;
}

type SaveState = 'idle' | 'saving' | 'saved' | 'error';
const SAVE_DELAY = 900;
const iconBtn =
  'touch-target inline-flex min-w-9 cursor-pointer items-center justify-center rounded-lg border px-2.5 transition disabled:cursor-not-allowed disabled:opacity-30';

export function SheetCardItem({
  card,
  index,
  total,
  accentColor = '#d97706',
  onMove,
  onDelete,
  onSaveDescription,
  onEditorChange,
  onCardUpdated,
  mentionScope,
}: SheetCardItemProps) {
  const navigate = useNavigate();
  const toast = useToast();
  const incoming = card.description ?? '';
  const [state, setState] = useState<SaveState>('idle');
  const [isEmpty, setIsEmpty] = useState(() => htmlToText(incoming).trim() === '');
  const [sheets, setSheets] = useState<SheetResponse[]>([]);

  const [isRenaming, setIsRenaming] = useState(false);
  const [draftTitle, setDraftTitle] = useState(card.name);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const cardContainerRef = useRef<HTMLDivElement>(null);
  const mentionableSheets = useMemo(() => filterMentionableSheets(sheets, mentionScope), [sheets, mentionScope]);
  const getSheets = useLatestGetter(mentionableSheets);
  const getMentionScope = useLatestGetter(mentionScope);

  const valueRef = useRef(incoming);
  const savedRef = useRef(incoming);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cardRef = useRef(card);
  const saveRef = useRef(onSaveDescription);

  useLayoutEffect(() => {
    cardRef.current = card;
    saveRef.current = onSaveDescription;
  }, [card, onSaveDescription]);

  useEffect(() => {
    void offlineSheetService.getAll().then(setSheets);
  }, []);

  const flush = async () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    const next = valueRef.current;
    if (next === savedRef.current) return;

    setState('saving');
    const ok = await saveRef.current(cardRef.current, next);
    if (!ok) {
      setState('error');
      return;
    }
    savedRef.current = next;
    setState(valueRef.current === next ? 'saved' : 'idle');
  };

  const flushRef = useRef(flush);
  useLayoutEffect(() => {
    flushRef.current = flush;
  }, []);

  const editor = useEditor({
    extensions: [
      StarterKit,
      createSheetMentionExtension(getSheets, {
        isSheetMentionable: (sheetId) => {
          const scope = getMentionScope();
          return !scope.ready || isSheetMentionable(sheetId, scope);
        },
      }),
    ],
    content: incoming,
    editorProps: {
      attributes: {
        class:
          'block w-full rounded-xl border border-transparent bg-transparent px-3 py-2 font-serif leading-relaxed text-amber-200/90 transition focus:border-amber-600/60 focus:bg-neutral-900/60 focus:outline-none min-h-[4rem]',
      },
    },
    onUpdate: ({ editor: ed }) => {
      const text = ed.getHTML();
      valueRef.current = text;
      setIsEmpty(ed.isEmpty);
      setState('idle');
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => void flushRef.current(), SAVE_DELAY);
    },
  });

  useEffect(() => {
    if (!cardContainerRef.current || !editor) return;
    const tippyDelegate = setupMentionPopovers(
      cardContainerRef.current,
      (path: string) => navigate(path),
      editor,
    );
    return () => tippyDelegate.destroy();
  }, [editor, navigate]);

  useEffect(() => {
    if (!editor) return;
    onEditorChange?.(card.id, editor);
    return () => onEditorChange?.(card.id, null);
  }, [editor, card.id, onEditorChange]);

  const startRenaming = () => {
    setConfirmingDelete(false);
    setDraftTitle(card.name);
    setIsRenaming(true);
  };

  const saveTitle = async () => {
    const newName = draftTitle.trim();
    if (!newName || newName === card.name) {
      setIsRenaming(false);
      setDraftTitle(card.name);
      return;
    }

    try {
      await offlineIdeaService.update(card.id, {
        ...toUpsert(card),
        name: newName,
      });
      setIsRenaming(false);
      toast.success('Duite renommée');
      onCardUpdated();
      notifyDataChanged('sheet-page');
    } catch (err) {
      console.error('Erreur renommage caractéristique :', err);
      toast.error('Impossible de renommer cette duite.');
    }
  };

  const rankLabel = String(index + 1).padStart(2, '0');

  return (
    <div
      ref={cardContainerRef}
      className="relative overflow-hidden rounded-r-2xl rounded-l-md border border-amber-900/25 border-l-2 bg-neutral-950/75 p-4 shadow-xl sm:p-5"
      style={{
        borderLeftColor: accentColor,
        backgroundImage: `linear-gradient(90deg, color-mix(in srgb, ${accentColor} 6%, transparent) 0%, transparent 35%)`,
      }}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="mb-1 flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.2em] text-amber-300/50">
            <span>Duite {rankLabel}</span>
            <span aria-hidden="true">·</span>
            <span>
              {index + 1}/{total}
            </span>
          </div>

          {isRenaming ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void saveTitle();
              }}
              className="flex flex-wrap items-center gap-2"
            >
              <input
                type="text"
                autoFocus
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setIsRenaming(false);
                    setDraftTitle(card.name);
                  }
                }}
                className="min-w-0 flex-1 rounded-xl border border-amber-900/40 bg-neutral-900 px-3 py-1 font-serif text-lg font-bold text-amber-100 focus:border-amber-500 focus:outline-none"
              />
              <button
                type="submit"
                className="touch-target cursor-pointer rounded-xl border border-amber-600 bg-amber-700 px-3 py-1.5 font-sans text-xs font-medium text-amber-50 hover:bg-amber-600"
              >
                OK
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsRenaming(false);
                  setDraftTitle(card.name);
                }}
                className="touch-target cursor-pointer rounded-xl border border-amber-900/30 bg-neutral-900 px-3 py-1.5 font-sans text-xs font-medium text-amber-200 hover:bg-neutral-800"
              >
                Annuler
              </button>
            </form>
          ) : (
            <h3 className="wrap-break-word font-serif text-lg font-bold text-amber-100 sm:text-xl">{card.name}</h3>
          )}

          {confirmingDelete ? (
            <div className="mt-2 flex flex-wrap items-center gap-2 rounded-xl border border-red-900/40 bg-red-950/35 px-3 py-1.5 font-sans text-xs text-red-200">
              <span>Retirer cette duite ?</span>
              <button
                type="button"
                onClick={() => {
                  setConfirmingDelete(false);
                  onDelete(card);
                }}
                className="cursor-pointer rounded-lg bg-red-700 px-2.5 py-1 font-medium text-white hover:bg-red-600"
              >
                Supprimer
              </button>
              <button
                type="button"
                onClick={() => setConfirmingDelete(false)}
                className="cursor-pointer rounded-lg px-2 py-1 text-red-200/80 hover:bg-red-900/40"
              >
                Garder
              </button>
            </div>
          ) : (
            <p role="status" className={`mt-0.5 h-4 font-sans text-[11px] ${state === 'error' ? 'text-red-400' : 'text-amber-200/50'}`}>
              {state === 'saving' && 'Enregistrement…'}
              {state === 'saved' && 'Tissé et enregistré'}
              {state === 'error' && (
                <>
                  Échec de l’enregistrement.{' '}
                  <button type="button" onClick={() => void flush()} className="cursor-pointer underline">
                    Réessayer
                  </button>
                </>
              )}
            </p>
          )}
        </div>

        <div className="hidden shrink-0 items-center gap-1.5 font-sans sm:flex">
          <button
            type="button"
            disabled={index === 0}
            onClick={() => onMove(index, -1)}
            aria-label="Monter la duite"
            title="Monter dans la trame"
            className={`${iconBtn} border-amber-900/30 bg-neutral-900 text-amber-200 hover:bg-neutral-800`}
          >
            <IconUp className="size-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            disabled={index === total - 1}
            onClick={() => onMove(index, 1)}
            aria-label="Descendre la duite"
            title="Descendre dans la trame"
            className={`${iconBtn} border-amber-900/30 bg-neutral-900 text-amber-200 hover:bg-neutral-800`}
          >
            <IconDown className="size-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={startRenaming}
            aria-label="Modifier le titre de la duite"
            title="Renommer sur place"
            className={`${iconBtn} border-amber-900/30 bg-neutral-900 text-amber-200 hover:bg-neutral-800`}
          >
            <IconEdit className="size-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setConfirmingDelete((v) => !v)}
            aria-label="Supprimer la duite"
            title="Supprimer cette duite"
            className={`${iconBtn} border-red-900/30 bg-red-950/50 text-red-300 hover:bg-red-900/80`}
          >
            <IconDelete className="size-4" aria-hidden="true" />
          </button>
        </div>

        <ActionMenu
          className="shrink-0 sm:hidden"
          label={`Actions de la duite ${card.name}`}
          items={[
            { key: 'up', label: 'Monter', icon: IconUp, disabled: index === 0, onSelect: () => onMove(index, -1) },
            { key: 'down', label: 'Descendre', icon: IconDown, disabled: index === total - 1, onSelect: () => onMove(index, 1) },
            { key: 'edit', label: 'Renommer sur place', icon: IconEdit, onSelect: startRenaming },
            { key: 'delete', label: 'Supprimer la duite', icon: IconDelete, danger: true, separatorBefore: true, onSelect: () => setConfirmingDelete(true) },
          ]}
        />
      </div>

      <div className="mt-3 border-t border-amber-900/20 pt-3">
        <div className="relative">
          {isEmpty && (
            <p
              aria-hidden="true"
              className="pointer-events-none absolute left-[calc(0.75rem+1px)] right-3 top-[calc(0.5rem+1px)] font-serif italic leading-relaxed text-amber-200/35"
            >
              À tisser… écrivez directement ici (@ pour citer une fiche)
            </p>
          )}
          <EditorContent editor={editor} />
        </div>
      </div>
    </div>
  );
}

export default SheetCardItem;