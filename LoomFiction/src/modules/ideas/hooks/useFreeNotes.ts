import { useEffect, useState } from 'react';
import { useUpdateIdea } from './useUpdateIdea';
import { useToast } from '../../../components/feedback/FeedbackProvider';
import { notifyDataChanged } from '../../../hooks/useDataChanged';
import { formatTextAsHtml, htmlToPlainText } from '../utils/sheetText';
import type { FreeIdea } from './useIdeasFilters';
import type { Draft } from './useSheetEditor';
import type { SheetResponse } from '../../../types/sheet';

interface Args {
  freeIdeas: FreeIdea[];
  sheets: SheetResponse[];
  refreshIdeas: () => unknown;
}

/** Brouillons d'édition directe dans les cartes des notes libres. */
export function useFreeNotes({ freeIdeas, sheets, refreshIdeas }: Args) {
  const toast = useToast();
  const { updateIdea } = useUpdateIdea();
  const [drafts, setDrafts] = useState<Record<number, Draft>>({});
  const [savingId, setSavingId] = useState<number | null>(null);

  useEffect(() => {
    setDrafts((prev) => {
      const next: Record<number, Draft> = {};
      for (const idea of freeIdeas) {
        const plain = htmlToPlainText(idea.description);
        const existing = prev[idea.id];
        next[idea.id] =
          !existing || (existing.name === idea.name && existing.description === plain)
            ? { name: idea.name, description: plain }
            : existing;
      }
      return next;
    });
  }, [freeIdeas]);

  const draftOf = (idea: FreeIdea): Draft =>
    drafts[idea.id] ?? { name: idea.name, description: htmlToPlainText(idea.description) };

  const setDraft = (idea: FreeIdea, patch: Partial<Draft>) =>
    setDrafts((prev) => ({ ...prev, [idea.id]: { ...draftOf(idea), ...patch } }));

  const save = async (idea: FreeIdea) => {
    const draft = drafts[idea.id];
    if (!draft || savingId === idea.id) return;
    const cleanName = draft.name.trim() || idea.name;

    setSavingId(idea.id);
    try {
      const updated = await updateIdea(idea.id, {
        name: cleanName,
        description: formatTextAsHtml(draft.description, sheets),
        categoryId: idea.categoryId,
        bookId: idea.bookId ?? null,
        status: idea.status,
        sortOrder: idea.sortOrder,
      });
      if (updated) {
        await refreshIdeas();
        notifyDataChanged('ideas-loom');
        toast.success('Note enregistrée');
      }
    } catch (err) {
      console.error('Erreur sauvegarde directe note libre :', err);
      toast.error('Impossible d’enregistrer la note.');
    } finally {
      setSavingId(null);
    }
  };

  return { draftOf, setDraft, save, savingId };
}

export type FreeNotes = ReturnType<typeof useFreeNotes>;