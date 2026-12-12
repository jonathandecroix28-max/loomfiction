import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import type { Editor } from '@tiptap/core';
import { offlineIdeaService } from '../../../services/offlineIdeaService';
import { offlineSheetService } from '../../../services/offlineSheetService';
import { offlineSheetVersionService } from '../../../services/offlineSheetVersionService';
import { offlineBookService } from '../../../services/offlineBookService';
import { useCategories } from '../../categories/hooks/useCategories';
import { useSheets } from '../hooks/useSheets';
import { useSheetImages } from '../hooks/useSheetImages';
import type { IdeaResponse } from '../../../types/idea';
import type { SheetResponse } from '../../../types/sheet';
import type { SheetVersion } from '../../../types/sheetVersion';
import type { BookResponse } from '../../../types/book';
import { useToast, useConfirm } from '../../../components/feedback/FeedbackProvider';
import { SheetCardItem } from '../components/SheetCardItem';
import { SheetConfigPanel } from '../components/SheetConfigPanel';
import { AttachNotesPanel } from '../components/AttachNotesPanel';
import { SheetDocument } from '../components/SheetDocument';
import { SheetNetwork } from '../components/SheetNetwork';
import {
  IconBack as IconArrowLeft,
  IconAdd,
  IconBooks,
  IconClose,
  IconEdit,
  IconHistory,
  IconPrint,
  IconSearch,
} from '../../../components/icons';
import { ActionMenu } from '../components/ActionMenu';
import { useExplorerOpen } from '../../../hooks/useExplorerOpen';
import { useDataChanged, notifyDataChanged } from '../../../hooks/useDataChanged';
import {
  isSheetMentionable,
  useSheetBookMap,
  type MentionScope,
} from '../../editor/utils/mentionScope';
import { htmlToText } from '../../../utils/versions/htmlText';
import { bookOfSheet, toUpsert } from '../sheetLinks';

type ViewMode = 'cards' | 'document' | 'network';

interface MentionMatchSummary {
  sheet: SheetResponse;
  count: number;
}

interface CardMentionUpdate {
  cardId: number;
  html: string;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function formatQuickTextAsHtml(raw: string): string {
  const paragraphs = raw
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean);

  if (paragraphs.length === 0) return '';

  return paragraphs
    .map((block) => {
      const escaped = escapeHtmlAttr(block).replace(/\n/g, '<br />');
      return `<p>${escaped}</p>`;
    })
    .join('');
}

function detectSheetMentions(
  currentSheet: SheetResponse,
  cards: IdeaResponse[],
  allSheets: SheetResponse[],
  mentionScope: MentionScope,
): { matches: MentionMatchSummary[]; cardUpdates: CardMentionUpdate[] } {
  const candidates = allSheets
    .filter((candidate) => {
      if (candidate.id === currentSheet.id || !candidate.name.trim()) return false;
      return isSheetMentionable(candidate.id, mentionScope);
    })
    .sort((a, b) => b.name.length - a.name.length);

  const countsById = new Map<number, MentionMatchSummary>();
  const cardUpdates: CardMentionUpdate[] = [];

  for (const card of cards) {
    const sourceHtml = card.description ?? '';
    if (!sourceHtml.trim()) continue;

    let nextHtml = sourceHtml;
    let cardChanged = false;

    for (const target of candidates) {
      const pattern = new RegExp(
        `(<span[^>]*data-type="mention"[^>]*>[\\s\\S]*?<\\/span>)|(^|[\\s(>])@?(${escapeRegExp(target.name)})(?=[\\s.,!?;:)<]|$)`,
        'gi',
      );

      nextHtml = nextHtml.replace(pattern, (fullMatch, existingMention, prefix, matchedName) => {
        if (existingMention) return existingMention;
        if (!matchedName) return fullMatch;

        cardChanged = true;
        const prev = countsById.get(target.id);
        countsById.set(target.id, {
          sheet: target,
          count: (prev?.count ?? 0) + 1,
        });

        const safeLabel = escapeHtmlAttr(target.name);
        return `${prefix ?? ''}<span class="inline-flex items-center gap-0.5 font-semibold text-amber-300 underline decoration-amber-600/60 decoration-dotted cursor-pointer hover:bg-amber-950/60 px-1 py-0.5 rounded transition-colors mention-item" data-type="mention" data-id="${target.id}" data-label="${safeLabel}"><span class="mention-at">@</span>${safeLabel}</span>`;
      });
    }

    if (cardChanged && nextHtml !== sourceHtml) {
      cardUpdates.push({ cardId: card.id, html: nextHtml });
    }
  }

  return {
    matches: Array.from(countsById.values()),
    cardUpdates,
  };
}

export function SheetPage() {
  const { sheetId } = useParams<{ sheetId: string }>();
  const navigate = useNavigate();
  const toast = useToast();
  const confirm = useConfirm();
  const { categories, isLoading: categoriesLoading } = useCategories();
  const { sheets, isLoading: sheetsLoading, refreshSheets } = useSheets();
  const { images } = useSheetImages();

  const [cards, setCards] = useState<IdeaResponse[]>([]);
  const [books, setBooks] = useState<BookResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [newCardName, setNewCardName] = useState('');
  const [showAddCard, setShowAddCard] = useState(false);
  const [creatingCard, setCreatingCard] = useState(false);
  const [quickDraft, setQuickDraft] = useState('');
  const [savingQuickDraft, setSavingQuickDraft] = useState(false);
  const [isConfigOpen, setIsConfigOpen] = useState(false);
  const [isAttachNotesOpen, setIsAttachNotesOpen] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>('cards');
  const [isNetworkImmersive, setIsNetworkImmersive] = useState(false);
  const [detectingMentions, setDetectingMentions] = useState(false);
  const [savingVersion, setSavingVersion] = useState(false);
  const [versionToInspect, setVersionToInspect] = useState<SheetVersion | null>(null);
  const [restoringVersion, setRestoringVersion] = useState(false);
  const [deletingSheet, setDeletingSheet] = useState(false);

  const [isExplorerOpen, setIsExplorerOpen] = useExplorerOpen();

  useEffect(() => {
    if (viewMode !== 'network') setIsNetworkImmersive(false);
  }, [viewMode]);

  const numericSheetId = sheetId ? Number(sheetId) : NaN;
  const sheet = useMemo(
    () => sheets.find((s) => s.id === numericSheetId) ?? null,
    [sheets, numericSheetId],
  );
  const category = useMemo(
    () => (sheet ? categories.find((c) => c.id === sheet.categoryId) ?? null : null),
    [categories, sheet],
  );
  const sheetBook = useMemo(() => {
    const id = bookOfSheet(cards);
    return id == null ? null : books.find((b) => b.id === id) ?? null;
  }, [cards, books]);

  const { bookBySheet, ready: bookMapReady } = useSheetBookMap(sheets);
  const mentionScope = useMemo<MentionScope>(
    () => ({
      targetBookId: sheetBook?.id ?? null,
      bookBySheet,
      ready: bookMapReady && !categoriesLoading && !sheetsLoading,
    }),
    [sheetBook?.id, bookBySheet, bookMapReady, categoriesLoading, sheetsLoading],
  );

  const editorsRef = useRef(new Map<number, Editor>());
  const setCardEditor = useCallback((cardId: number, editor: Editor | null) => {
    if (editor) editorsRef.current.set(cardId, editor);
    else editorsRef.current.delete(cardId);
  }, []);

  useEffect(() => {
    offlineBookService
      .getAll()
      .then((list) => setBooks(list ?? []))
      .catch((err) => console.error('Erreur de chargement des romans :', err));
  }, []);

  const loadSheetData = useCallback(
    async ({ silent = false }: { silent?: boolean } = {}) => {
      if (!sheetId || Number.isNaN(numericSheetId)) {
        if (!silent) setLoading(false);
        return;
      }

      if (!silent) setLoading(true);
      try {
        const allIdeas = await offlineIdeaService.getAll();
        const sheetCards = (allIdeas || [])
          .filter((idea) => idea.sheetId === numericSheetId)
          .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.id - b.id);
        setCards(sheetCards);
      } catch (err) {
        console.error('Erreur lors du chargement de la fiche :', err);
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [sheetId, numericSheetId],
  );

  useEffect(() => {
    void loadSheetData();
  }, [loadSheetData]);

  useDataChanged((source) => {
    if (source === 'sheet-page') return;
    void refreshSheets();
    void loadSheetData({ silent: true });
    offlineBookService
      .getAll()
      .then((list) => setBooks(list ?? []))
      .catch(() => {});
  });

  const handleSaveDescription = useCallback(
    async (card: IdeaResponse, newDescription: string): Promise<boolean> => {
      try {
        await offlineIdeaService.update(card.id, {
          ...toUpsert(card),
          description: newDescription,
        });
        setCards((prev) =>
          prev.map((c) => (c.id === card.id ? { ...c, description: newDescription } : c)),
        );
        notifyDataChanged('sheet-page');
        return true;
      } catch (err) {
        console.error('Erreur lors de la sauvegarde :', err);
        return false;
      }
    },
    [],
  );

  const handleQuickWriteSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = quickDraft.trim();
    if (!trimmed || !sheet || savingQuickDraft) return;

    setSavingQuickDraft(true);
    try {
      const firstLine = trimmed.split('\n')[0].trim();
      const autoTitle =
        firstLine.length > 60
          ? `${firstLine.slice(0, 57).trim()}…`
          : firstLine || `Duite ${cards.length + 1}`;

      await offlineIdeaService.create({
        name: autoTitle,
        description: formatQuickTextAsHtml(trimmed),
        categoryId: sheet.categoryId,
        sheetId: sheet.id,
        status: cards[0]?.status || 'draft',
        sortOrder: cards.length,
        bookId: bookOfSheet(cards),
      });

      await loadSheetData({ silent: true });
      setQuickDraft('');
      notifyDataChanged('sheet-page');
      toast.success('Note ajoutée à la fiche');
    } catch (err) {
      console.error("Erreur lors de l'ajout rapide :", err);
      toast.error("Impossible d'enregistrer la note.");
    } finally {
      setSavingQuickDraft(false);
    }
  };

  const handleAddCard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCardName.trim() || !sheet || creatingCard) return;
    setCreatingCard(true);

    try {
      await offlineIdeaService.create({
        name: newCardName.trim(),
        description: '',
        categoryId: sheet.categoryId,
        sheetId: sheet.id,
        status: cards[0]?.status || 'draft',
        sortOrder: cards.length,
        bookId: bookOfSheet(cards),
      });
      await loadSheetData({ silent: true });
      setNewCardName('');
      setShowAddCard(false);
      notifyDataChanged('sheet-page');
      toast.success('Duite ajoutée à la trame');
    } catch (err) {
      console.error("Erreur lors de l'ajout de la duite :", err);
      toast.error("Impossible d'ajouter la duite.");
    } finally {
      setCreatingCard(false);
    }
  };

  const handleMoveCard = async (index: number, delta: -1 | 1) => {
    const targetIndex = index + delta;
    if (targetIndex < 0 || targetIndex >= cards.length) return;

    const reordered = [...cards];
    [reordered[index], reordered[targetIndex]] = [reordered[targetIndex], reordered[index]];

    const updated = reordered.map((c, idx) => ({ ...c, sortOrder: idx }));
    setCards(updated);

    try {
      for (const c of updated) {
        await offlineIdeaService.update(c.id, {
          ...toUpsert(c),
          sortOrder: c.sortOrder,
        });
      }
      notifyDataChanged('sheet-page');
    } catch (err) {
      console.error('Erreur lors du réordonnancement :', err);
      toast.error('Impossible de réordonner les duites.');
      await loadSheetData();
    }
  };

  const handleDeleteCard = async (card: IdeaResponse) => {
    try {
      await offlineIdeaService.remove(card.id);
      setCards((prev) => prev.filter((c) => c.id !== card.id));
      notifyDataChanged('sheet-page');
      toast.success('Duite retirée');
    } catch (err) {
      console.error('Erreur lors de la suppression :', err);
      toast.error('Impossible de supprimer la duite.');
    }
  };

  /** Supprime une fiche (par défaut la fiche courante) et toutes ses duites. */
  const handleDeleteSheet = async (targetId: number = numericSheetId) => {
    const target = sheets.find((s) => s.id === targetId);
    if (!target || deletingSheet) return;

    let targetCards: IdeaResponse[] = cards;
    if (targetId !== numericSheetId) {
      const allIdeas = await offlineIdeaService.getAll();
      targetCards = (allIdeas || []).filter((idea) => idea.sheetId === targetId);
    }

    const confirmed = await confirm({
      title: `Supprimer « ${target.name} » ?`,
      message:
        targetCards.length > 0
          ? `La fiche et ses ${targetCards.length} ${targetCards.length > 1 ? 'duites seront supprimées' : 'duite sera supprimée'} définitivement. Cette action est irréversible.`
          : 'Cette action est irréversible.',
      confirmLabel: 'Supprimer',
      tone: 'danger',
    });
    if (!confirmed) return;

    setDeletingSheet(true);
    try {
      for (const card of targetCards) {
        await offlineIdeaService.remove(card.id);
      }
      await offlineSheetService.remove(targetId);
      await refreshSheets();
      notifyDataChanged('sheet-page');
      toast.success('Fiche supprimée');
      if (targetId === numericSheetId) navigate('/ideas');
    } catch (err) {
      console.error('Erreur lors de la suppression de la fiche :', err);
      toast.error('Impossible de supprimer la fiche.');
    } finally {
      setDeletingSheet(false);
    }
  };

  const handleDetectMentions = async () => {
    if (!sheet || detectingMentions) return;
    setDetectingMentions(true);

    try {
      const { matches, cardUpdates } = detectSheetMentions(sheet, cards, sheets, mentionScope);

      if (matches.length === 0) {
        toast.info('Aucune mention de fiche détectée dans les duites.');
        return;
      }

      const summary = matches
        .map((m) => `@${m.sheet.name} (${m.count} ${m.count > 1 ? 'fois' : 'fois'})`)
        .join(', ');

      const confirmed = await confirm({
        title: 'Convertir en mentions @ ?',
        message: `Mentions détectées : ${summary}. Voulez-vous les convertir en liens cliquables ?`,
        confirmLabel: 'Convertir',
        tone: 'default',
      });

      if (!confirmed) return;

      for (const update of cardUpdates) {
        const card = cards.find((c) => c.id === update.cardId);
        if (!card) continue;

        await offlineIdeaService.update(card.id, {
          ...toUpsert(card),
          description: update.html,
        });

        const activeEditor = editorsRef.current.get(card.id);
        if (activeEditor && activeEditor.getHTML() !== update.html) {
          activeEditor.commands.setContent(update.html, { emitUpdate: false });
        }
      }

      setCards((prev) =>
        prev.map((c) => {
          const upd = cardUpdates.find((u) => u.cardId === c.id);
          return upd ? { ...c, description: upd.html } : c;
        }),
      );

      notifyDataChanged('sheet-page');
      toast.success('Mentions @ tissées dans les duites');
    } catch (err) {
      console.error('Erreur lors de la détection des mentions :', err);
      toast.error('Impossible de détecter les mentions.');
    } finally {
      setDetectingMentions(false);
    }
  };

  const handleCreateVersion = async () => {
    if (!sheet || savingVersion) return;
    setSavingVersion(true);
    try {
      await offlineSheetVersionService.createFromSheet({ id: sheet.id, name: sheet.name }, cards);
      notifyDataChanged('sheet-page');
      toast.success('Version de la fiche enregistrée');
    } catch (err) {
      console.error('Erreur lors de la création de la version :', err);
      toast.error('Impossible d’enregistrer une version.');
    } finally {
      setSavingVersion(false);
    }
  };

  const handleRestoreVersion = async () => {
    if (!sheet || !versionToInspect || restoringVersion) return;
    setRestoringVersion(true);
    try {
      const snapshotCards = [...(versionToInspect.cards ?? [])].sort(
        (a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0),
      );
      const fallbackBookId = bookOfSheet(cards);
      const fallbackStatus = cards[0]?.status || 'draft';

      if (snapshotCards.length > 0) {
        for (let i = 0; i < snapshotCards.length; i++) {
          const snap = snapshotCards[i];
          const existing = cards[i];

          if (existing) {
            await offlineIdeaService.update(existing.id, {
              ...toUpsert(existing),
              name: snap.name,
              description: snap.description ?? '',
              status: snap.status ?? existing.status,
              sortOrder: snap.sortOrder ?? i,
              bookId: snap.bookId ?? existing.bookId ?? null,
              categoryId: snap.categoryId ?? existing.categoryId,
            });
          } else {
            await offlineIdeaService.create({
              name: snap.name,
              description: snap.description ?? '',
              categoryId: snap.categoryId ?? sheet.categoryId,
              sheetId: sheet.id,
              status: snap.status ?? fallbackStatus,
              sortOrder: snap.sortOrder ?? i,
              bookId: snap.bookId ?? fallbackBookId,
            });
          }
        }

        if (cards.length > snapshotCards.length) {
          for (let i = snapshotCards.length; i < cards.length; i++) {
            await offlineIdeaService.remove(cards[i].id);
          }
        }
      }

      if (versionToInspect.name && versionToInspect.name.trim() !== sheet.name) {
        await offlineSheetService.update(sheet.id, {
          name: versionToInspect.name.trim(),
          categoryId: sheet.categoryId,
        });
        await refreshSheets();
      }

      await loadSheetData();
      setVersionToInspect(null);
      setViewMode('cards');
      notifyDataChanged('sheet-page');
      toast.success(`Version v${versionToInspect.versionNumber} restaurée`);
    } catch (err) {
      console.error('Erreur lors de la restauration de la version :', err);
      toast.error('Impossible de restaurer cette version.');
    } finally {
      setRestoringVersion(false);
    }
  };

  if (loading || sheetsLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#1c1411]">
        <p className="animate-pulse font-serif text-lg italic text-amber-200/60">
          Chargement de la fiche…
        </p>
      </div>
    );
  }

  if (!sheet) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#1c1411] p-6 text-center text-[#fcf9f2]">
        <h2 className="font-serif text-2xl font-bold text-amber-100">Fiche introuvable</h2>
        <p className="font-sans text-sm text-amber-200/60">
          Cette fiche n’existe pas ou a été supprimée.
        </p>
        <button
          type="button"
          onClick={() => navigate('/ideas')}
          className="cursor-pointer rounded-xl border border-amber-600 bg-amber-700 px-4 py-2 font-sans text-sm font-medium text-amber-50 hover:bg-amber-600"
        >
          Retour aux idées
        </button>
      </div>
    );
  }

  const accent = category?.color || '#d97706';
  const sheetAvatar = images[String(sheet.id)] ?? (sheet as { imageUrl?: string }).imageUrl;

  return (
    <div
      className={`flex bg-[#1c1411] text-[#fcf9f2] ${
        viewMode === 'network' && isNetworkImmersive ? 'h-dvh overflow-hidden' : 'min-h-screen'
      }`}
    >
      <div className="flex min-w-0 flex-1 flex-col">
        {!(viewMode === 'network' && isNetworkImmersive) && (
          <header className="sticky top-(--nav-top,0px) z-30 border-b border-amber-900/30 bg-[#1c1411]/95 px-4 py-3 backdrop-blur-md sm:px-6 print:hidden">
            <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2 sm:gap-3">
                <button
                  type="button"
                  onClick={() => navigate('/ideas')}
                  className="touch-target inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-amber-900/40 bg-neutral-900 px-3 py-2 font-sans text-xs font-medium text-amber-200 transition hover:bg-neutral-800"
                >
                  <IconArrowLeft className="size-4" />
                  <span className="hidden sm:inline">Toile</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsExplorerOpen(!isExplorerOpen)}
                  className="touch-target inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-amber-900/40 bg-neutral-900 px-3 py-2 font-sans text-xs font-medium text-amber-200 transition hover:bg-neutral-800"
                >
                  <IconBooks className="size-4" />
                  <span className="hidden sm:inline">Métier</span>
                </button>

                <div className="flex min-w-0 items-center gap-2.5">
                  {sheetAvatar && (
                    <img
                      src={sheetAvatar}
                      alt=""
                      className="size-9 shrink-0 rounded-full border-2 object-cover"
                      style={{ borderColor: accent }}
                    />
                  )}
                  <div className="min-w-0">
                    <h1 className="truncate font-serif text-lg font-bold text-amber-100 sm:text-xl">
                      {sheet.name}
                    </h1>
                    {category && (
                      <span
                        className="mt-0.5 inline-block rounded-full border px-2.5 py-0.5 font-sans text-[11px] font-medium"
                        style={{
                          borderColor: category.color,
                          color: category.color,
                        }}
                      >
                        Fil · {category.name}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2 font-sans">
                {viewMode === 'cards' && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setIsAttachNotesOpen(false);
                        setIsConfigOpen((v) => !v);
                      }}
                      className={`touch-target hidden cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition md:inline-flex ${
                        isConfigOpen
                          ? 'border-amber-500 bg-amber-700 text-amber-50'
                          : 'border-amber-900/40 bg-neutral-900 text-amber-200 hover:bg-neutral-800'
                      }`}
                    >
                      <IconEdit className="size-3.5" />
                      <span>Réglages</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setIsConfigOpen(false);
                        setIsAttachNotesOpen((v) => !v);
                      }}
                      className={`touch-target hidden cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition md:inline-flex ${
                        isAttachNotesOpen
                          ? 'border-amber-500 bg-amber-700 text-amber-50'
                          : 'border-amber-900/40 bg-neutral-900 text-amber-200 hover:bg-neutral-800'
                      }`}
                    >
                      <IconBooks className="size-3.5" />
                      <span>Notes libres</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleDetectMentions()}
                      disabled={detectingMentions}
                      className="touch-target hidden cursor-pointer items-center gap-1.5 rounded-xl border border-amber-900/40 bg-neutral-900 px-3 py-2 text-xs font-medium text-amber-200 transition hover:bg-neutral-800 disabled:opacity-50 md:inline-flex"
                    >
                      <IconSearch className="size-3.5" />
                      <span>{detectingMentions ? 'Détection…' : 'Détecter @'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleCreateVersion()}
                      disabled={savingVersion}
                      className="touch-target hidden cursor-pointer items-center gap-1.5 rounded-xl border border-amber-900/40 bg-neutral-900 px-3 py-2 text-xs font-medium text-amber-200 transition hover:bg-neutral-800 disabled:opacity-50 md:inline-flex"
                    >
                      <IconHistory className="size-3.5" />
                      <span>{savingVersion ? 'Sauvegarde…' : 'Versionner'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleDeleteSheet()}
                      disabled={deletingSheet}
                      className="touch-target hidden cursor-pointer items-center gap-1.5 rounded-xl border border-red-900/60 bg-red-950/40 px-3 py-2 text-xs font-medium text-red-300 transition hover:bg-red-900/50 disabled:opacity-50 md:inline-flex"
                    >
                      <IconClose className="size-3.5" />
                      <span>Supprimer</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setIsConfigOpen(false);
                        setIsAttachNotesOpen(false);
                        setShowAddCard((v) => !v);
                      }}
                      className="touch-target inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-amber-600 bg-amber-700 px-3.5 py-2 text-xs font-semibold text-amber-50 shadow-md transition hover:bg-amber-600"
                    >
                      <IconAdd className="size-4" />
                      <span className="hidden sm:inline">Duite</span>
                    </button>

                    <ActionMenu
                      className="md:hidden"
                      label="Actions de la fiche"
                      items={[
                        {
                          key: 'config',
                          label: 'Réglages',
                          icon: IconEdit,
                          onSelect: () => {
                            setIsAttachNotesOpen(false);
                            setIsConfigOpen((v) => !v);
                          },
                        },
                        {
                          key: 'attach',
                          label: 'Notes libres',
                          icon: IconBooks,
                          onSelect: () => {
                            setIsConfigOpen(false);
                            setIsAttachNotesOpen((v) => !v);
                          },
                        },
                        {
                          key: 'detect',
                          label: detectingMentions ? 'Détection…' : 'Détecter @',
                          icon: IconSearch,
                          disabled: detectingMentions,
                          onSelect: () => void handleDetectMentions(),
                        },
                        {
                          key: 'version',
                          label: savingVersion ? 'Sauvegarde…' : 'Versionner',
                          icon: IconHistory,
                          disabled: savingVersion,
                          onSelect: () => void handleCreateVersion(),
                        },
                        {
                          key: 'delete',
                          label: deletingSheet ? 'Suppression…' : 'Supprimer la fiche',
                          icon: IconClose,
                          disabled: deletingSheet,
                          onSelect: () => void handleDeleteSheet(),
                        },
                      ]}
                    />
                  </>
                )}

                {viewMode === 'document' && (
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="touch-target inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-amber-600 bg-amber-700 px-3.5 py-2 text-xs font-semibold text-amber-50 shadow-md transition hover:bg-amber-600"
                  >
                    <IconPrint className="size-4" />
                    <span>Imprimer</span>
                  </button>
                )}
              </div>
            </div>

            {/* Rangée dédiée : le sélecteur de vue reste à la même place quel que soit l'onglet */}
            <div className="mx-auto mt-2.5 max-w-5xl font-sans">
              <div
                role="tablist"
                aria-label="Mode d’affichage de la fiche"
                className="grid w-full grid-cols-3 gap-0.5 rounded-xl border border-amber-900/40 bg-neutral-900 p-0.5 sm:w-80"
              >
                {(
                  [
                    ['cards', 'Duite'],
                    ['document', 'Étoffe'],
                    ['network', 'Réseau'],
                  ] as const
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    role="tab"
                    aria-selected={viewMode === mode}
                    onClick={() => setViewMode(mode)}
                    className={`touch-target cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                      viewMode === mode
                        ? 'bg-amber-700 text-amber-50 shadow-sm'
                        : 'text-amber-200/70 hover:text-amber-100'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </header>
        )}

        <main
          onClick={() => {
            if (isExplorerOpen && window.innerWidth < 768) {
              setIsExplorerOpen(false);
            }
          }}
          className={
            viewMode === 'network'
              ? 'flex min-h-0 flex-1 flex-col overflow-hidden'
              : 'mx-auto w-full max-w-4xl flex-1 px-4 py-6 sm:px-6 sm:py-8 print:max-w-none print:px-0 print:py-0'
          }
        >
          {versionToInspect && (
            <section
              aria-label={`Aperçu de la version ${versionToInspect.versionNumber}`}
              className="mb-6 rounded-r-2xl rounded-l-md border border-amber-700/45 border-l-4 bg-neutral-950/95 p-5 shadow-xl"
              style={{ borderLeftColor: accent }}
            >
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-amber-900/30 pb-3">
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-amber-400">
                    Archive · Version v{versionToInspect.versionNumber}
                  </p>
                  <h2 className="font-serif text-xl font-bold text-amber-100">
                    {versionToInspect.name}
                  </h2>
                </div>
                <div className="flex items-center gap-2 font-sans">
                  <button
                    type="button"
                    onClick={() => setVersionToInspect(null)}
                    className="cursor-pointer rounded-xl border border-amber-900/40 bg-neutral-900 px-3 py-1.5 text-xs text-amber-200 hover:bg-neutral-800"
                  >
                    Fermer
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleRestoreVersion()}
                    disabled={restoringVersion}
                    className="cursor-pointer rounded-xl border border-amber-600 bg-amber-700 px-3.5 py-1.5 text-xs font-semibold text-amber-50 hover:bg-amber-600 disabled:opacity-50"
                  >
                    {restoringVersion ? 'Restauration…' : 'Restaurer cette version'}
                  </button>
                </div>
              </div>

              <div className="mt-4 space-y-3">
                {(versionToInspect.cards ?? []).map((item, idx) => (
                  <div
                    key={`${item.name}-${idx}`}
                    className="rounded-xl border border-amber-900/25 bg-neutral-900/75 p-3.5"
                  >
                    <h3 className="font-serif text-sm font-bold text-amber-200">{item.name}</h3>
                    <p className="mt-1 whitespace-pre-wrap font-serif text-xs leading-relaxed text-amber-200/75">
                      {htmlToText(item.description || '') || '—'}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {viewMode === 'network' ? (
            <SheetNetwork
              currentSheetId={sheet.id}
              onOpenSheet={(targetId) => navigate(`/ideas/fiches/${targetId}`)}
              isImmersive={isNetworkImmersive}
              onToggleImmersive={() => setIsNetworkImmersive((v) => !v)}
              onDeleteSheet={(id) => void handleDeleteSheet(id)}
            />
          ) : viewMode === 'document' ? (
            <SheetDocument sheet={sheet} category={category} cards={cards} />
          ) : (
            <div className="space-y-4">
              <form
                onSubmit={handleQuickWriteSubmit}
                className="rounded-r-2xl rounded-l-md border border-amber-900/35 border-l-4 bg-neutral-950/75 p-3.5 font-sans shadow-lg"
                style={{ borderLeftColor: accent }}
              >
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-amber-300/60">
                    Écriture rapide sur « {sheet.name} »
                  </span>
                  <span className="hidden text-[11px] text-amber-200/40 sm:inline">
                    Ctrl/Cmd + Entrée pour ajouter
                  </span>
                </div>
                <textarea
                  rows={2}
                  value={quickDraft}
                  onChange={(e) => setQuickDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                      e.preventDefault();
                      void handleQuickWriteSubmit();
                    }
                  }}
                  placeholder="Écrire directement une idée, une scène ou une remarque sur cette fiche…"
                  className="w-full resize-y rounded-xl border border-amber-900/35 bg-neutral-900/90 px-3.5 py-2 font-serif text-sm leading-relaxed text-amber-100 placeholder:text-amber-200/35 focus:border-amber-500 focus:outline-none"
                />
                <div className="mt-2 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsConfigOpen(false);
                      setIsAttachNotesOpen(false);
                      setShowAddCard(true);
                    }}
                    className="cursor-pointer text-xs text-amber-300/75 underline decoration-amber-700/60 underline-offset-4 hover:text-amber-200"
                  >
                    Duite avec titre personnalisé
                  </button>
                  <button
                    type="submit"
                    disabled={!quickDraft.trim() || savingQuickDraft}
                    className="touch-target cursor-pointer rounded-xl border border-amber-600 bg-amber-700 px-3.5 py-1.5 text-xs font-semibold text-amber-50 transition hover:bg-amber-600 disabled:opacity-45"
                  >
                    {savingQuickDraft ? 'Ajout…' : 'Ajouter à la fiche'}
                  </button>
                </div>
              </form>

              {isConfigOpen && (
                <SheetConfigPanel
                  sheet={sheet}
                  cards={cards}
                  onClose={() => setIsConfigOpen(false)}
                  onSuccess={async () => {
                    await Promise.all([refreshSheets(), loadSheetData({ silent: true })]);
                  }}
                />
              )}

              {isAttachNotesOpen && (
                <AttachNotesPanel
                  sheet={sheet}
                  cards={cards}
                  onClose={() => setIsAttachNotesOpen(false)}
                  onAttached={async () => {
                    await loadSheetData({ silent: true });
                    notifyDataChanged('sheet-page');
                  }}
                />
              )}

              {showAddCard && (
                <form
                  onSubmit={handleAddCard}
                  className="rounded-r-2xl rounded-l-md border border-amber-800/35 border-l-4 bg-neutral-950/90 p-4 font-sans shadow-xl"
                  style={{ borderLeftColor: accent }}
                >
                  <div className="mb-2 flex items-center justify-between">
                    <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-amber-300/60">
                      Ajouter une duite à la trame
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setShowAddCard(false);
                        setNewCardName('');
                      }}
                      aria-label="Fermer l'ajout de duite"
                      className="cursor-pointer rounded-lg p-1 text-amber-200/60 hover:bg-neutral-900 hover:text-amber-100"
                    >
                      <IconClose className="size-4" />
                    </button>
                  </div>
                  <div className="flex flex-col gap-2.5 sm:flex-row">
                    <input
                      type="text"
                      value={newCardName}
                      autoFocus
                      onChange={(e) => setNewCardName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') {
                          setShowAddCard(false);
                          setNewCardName('');
                        }
                      }}
                      placeholder="Titre de la duite (ex: Motif, Alliances, Lieu d'ancrage…)"
                      className="min-w-0 flex-1 rounded-xl border border-amber-900/40 bg-neutral-900 px-3.5 py-2 font-serif text-sm text-amber-100 placeholder:text-amber-200/35 focus:border-amber-500 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={!newCardName.trim() || creatingCard}
                      className="touch-target cursor-pointer rounded-xl border border-amber-600 bg-amber-700 px-4 py-2 text-xs font-semibold text-amber-50 transition hover:bg-amber-600 disabled:opacity-45"
                    >
                      {creatingCard ? 'Ajout…' : 'Tisser'}
                    </button>
                  </div>
                </form>
              )}

              {cards.length === 0 ? (
                <div
                  className="rounded-r-2xl rounded-l-md border border-dashed border-amber-900/35 border-l-4 bg-neutral-950/60 py-14 text-center"
                  style={{ borderLeftColor: accent }}
                >
                  <p className="font-serif text-amber-200/60">
                    Aucune duite tissée sur cette fiche pour l’instant.
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowAddCard(true)}
                    className="mt-4 cursor-pointer rounded-xl border border-amber-600 bg-amber-700 px-4 py-2 font-sans text-xs font-semibold text-amber-50 hover:bg-amber-600"
                  >
                    + Ajouter une première duite
                  </button>
                </div>
              ) : (
                cards.map((card, index) => (
                  <SheetCardItem
                    key={card.id}
                    card={card}
                    index={index}
                    total={cards.length}
                    accentColor={accent}
                    onMove={handleMoveCard}
                    onDelete={handleDeleteCard}
                    onSaveDescription={handleSaveDescription}
                    onEditorChange={setCardEditor}
                    onCardUpdated={() => void loadSheetData({ silent: true })}
                    mentionScope={mentionScope}
                  />
                ))
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

export default SheetPage;