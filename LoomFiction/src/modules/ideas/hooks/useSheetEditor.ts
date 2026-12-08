import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { useUpdateIdea } from './useUpdateIdea';
import { useCreateIdea } from './useCreateIdea';
import { offlineSheetService } from '../../../services/offlineSheetService';
import { useToast } from '../../../components/feedback/FeedbackProvider';
import { notifyDataChanged } from '../../../hooks/useDataChanged';
import { bookOfSheet } from '../../sheets/sheetLinks';
import { formatTextAsHtml, htmlToPlainText, injectSheetMentions, plural } from '../utils/sheetText';
import type { IdeaResponse } from '../../../types/idea';
import type { SheetResponse } from '../../../types/sheet';

export type Draft = { name: string; description: string };

interface Args {
  sheets: SheetResponse[];
  cardsBySheet: Map<number, IdeaResponse[]>;
  refreshIdeas: () => unknown;
  refreshSheets: () => unknown;
}

/** Édition directe d'une fiche ouverte dans le tiroir (titre, duites, nouvelle duite, détection de mentions). */
export function useSheetEditor({ sheets, cardsBySheet, refreshIdeas, refreshSheets }: Args) {
  const toast = useToast();
  const { updateIdea } = useUpdateIdea();
  const { createIdea } = useCreateIdea();

  const [activeSheetId, setActiveSheetId] = useState<number | null>(null);
  const [titleDraft, setTitleDraft] = useState('');
  const [savingTitle, setSavingTitle] = useState(false);
  const [cardDrafts, setCardDrafts] = useState<Record<number, Draft>>({});
  const [savingCardId, setSavingCardId] = useState<number | null>(null);
  const [detecting, setDetecting] = useState(false);
  const [newCardTitle, setNewCardTitle] = useState('');
  const [newCardBody, setNewCardBody] = useState('');
  const [addingCard, setAddingCard] = useState(false);

  const activeSheet = useMemo(
    () => (activeSheetId != null ? sheets.find((s) => s.id === activeSheetId) ?? null : null),
    [sheets, activeSheetId],
  );
  const activeCards = useMemo(
    () => (activeSheet ? cardsBySheet.get(activeSheet.id) ?? [] : []),
    [activeSheet, cardsBySheet],
  );

  useEffect(() => {
    if (!activeSheet) return;
    setTitleDraft(activeSheet.name);
    setCardDrafts((prev) => {
      const next: Record<number, Draft> = {};
      for (const card of activeCards) {
        next[card.id] = prev[card.id] ?? {
          name: card.name,
          description: htmlToPlainText(card.description),
        };
      }
      return next;
    });
  }, [activeSheet, activeCards]);

  const open = useCallback(
    (sheetId: number, fallback?: SheetResponse) => {
      const target = sheets.find((s) => s.id === sheetId) ?? fallback;
      setActiveSheetId(sheetId);
      if (target) setTitleDraft(target.name);
      setNewCardTitle('');
      setNewCardBody('');
    },
    [sheets],
  );

  const close = useCallback(() => setActiveSheetId(null), []);

  const afterChange = async (both = false) => {
    await (both ? Promise.all([refreshIdeas(), refreshSheets()]) : refreshIdeas());
    notifyDataChanged('ideas-loom');
  };

  const draftOf = (card: IdeaResponse): Draft =>
    cardDrafts[card.id] ?? { name: card.name, description: htmlToPlainText(card.description) };

  const setDraft = (card: IdeaResponse, patch: Partial<Draft>) =>
    setCardDrafts((prev) => ({ ...prev, [card.id]: { ...draftOf(card), ...patch } }));

  const saveTitle = async () => {
    if (!activeSheet || savingTitle) return;
    const clean = titleDraft.trim();
    if (!clean || clean === activeSheet.name) return;

    setSavingTitle(true);
    try {
      await offlineSheetService.update(activeSheet.id, {
        name: clean,
        categoryId: activeSheet.categoryId,
      });
      await refreshSheets();
      notifyDataChanged('ideas-loom');
      toast.success('Titre de la fiche enregistré');
    } catch (err) {
      console.error('Erreur mise à jour titre fiche :', err);
      toast.error('Impossible de renommer la fiche.');
    } finally {
      setSavingTitle(false);
    }
  };

  const saveCard = async (card: IdeaResponse) => {
    const draft = cardDrafts[card.id];
    if (!draft || savingCardId === card.id) return;
    const cleanName = draft.name.trim() || card.name;

    setSavingCardId(card.id);
    try {
      const updated = await updateIdea(card.id, {
        name: cleanName,
        // « @NomDeFiche » devient une vraie mention à l'enregistrement
        description: formatTextAsHtml(draft.description, sheets),
        categoryId: card.categoryId,
        bookId: card.bookId ?? null,
        status: card.status,
        sortOrder: card.sortOrder,
      });
      if (updated) {
        await afterChange();
        toast.success(`« ${cleanName} » enregistré`);
      }
    } catch (err) {
      console.error('Erreur sauvegarde duite :', err);
      toast.error('Impossible d’enregistrer cette duite.');
    } finally {
      setSavingCardId(null);
    }
  };

  const addCard = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeSheet || addingCard) return;
    const cleanTitle = newCardTitle.trim();
    if (!cleanTitle) return;

    setAddingCard(true);
    try {
      const res = await createIdea({
        name: cleanTitle,
        description: formatTextAsHtml(newCardBody, sheets),
        categoryId: activeSheet.categoryId,
        sheetId: activeSheet.id,
        bookId: bookOfSheet(activeCards),
        status: 'draft',
        sortOrder: activeCards.length,
      });
      if (res) {
        setNewCardTitle('');
        setNewCardBody('');
        await afterChange();
        toast.success('Duite ajoutée à la fiche');
      }
    } catch (err) {
      console.error('Erreur ajout duite :', err);
      toast.error('Impossible d’ajouter la duite.');
    } finally {
      setAddingCard(false);
    }
  };

  /** Détecte les noms d'autres fiches dans les textes et les transforme en mentions. */
  const detectMentions = async (targetSheet?: SheetResponse) => {
    if (detecting) return;
    setDetecting(true);

    try {
      const sheetsToScan = targetSheet ? [targetSheet] : sheets;
      let total = 0;
      const nextDrafts = { ...cardDrafts };

      for (const sheet of sheetsToScan) {
        const others = sheets.filter((s) => s.id !== sheet.id);
        if (others.length === 0) continue;

        for (const card of cardsBySheet.get(sheet.id) ?? []) {
          const currentPlain = nextDrafts[card.id]?.description ?? htmlToPlainText(card.description);
          const { updatedText, addedCount } = injectSheetMentions(currentPlain, others);
          if (addedCount === 0 || updatedText === currentPlain) continue;

          total += addedCount;
          const currentName = nextDrafts[card.id]?.name ?? card.name;
          nextDrafts[card.id] = { name: currentName, description: updatedText };

          await updateIdea(card.id, {
            name: currentName,
            description: formatTextAsHtml(updatedText, sheets),
            categoryId: card.categoryId,
            bookId: card.bookId ?? null,
            status: card.status,
            sortOrder: card.sortOrder,
          });
        }
      }

      if (total > 0) {
        setCardDrafts(nextDrafts);
        await afterChange(true);
        toast.success(plural(total, 'mention détectée et reliée', 'mentions détectées et reliées'));
      } else {
        toast.info('Aucune nouvelle mention de fiche détectée dans le texte.');
      }
    } catch (err) {
      console.error('Erreur détection des mentions :', err);
      toast.error('Impossible d’analyser les mentions.');
    } finally {
      setDetecting(false);
    }
  };

  return {
    activeSheet,
    activeCards,
    open,
    close,
    titleDraft,
    setTitleDraft,
    savingTitle,
    saveTitle,
    draftOf,
    setDraft,
    saveCard,
    savingCardId,
    newCardTitle,
    setNewCardTitle,
    newCardBody,
    setNewCardBody,
    addingCard,
    addCard,
    detecting,
    detectMentions,
  };
}

export type SheetEditor = ReturnType<typeof useSheetEditor>;