import { useMemo, useState } from 'react';
import type { IdeaResponse, IdeaStatus } from '../../../types/idea';
import type { BookResponse } from '../../../types/book';
import type { SheetResponse } from '../../../types/sheet';
import { bookOfSheet, foldText } from '../../sheets/sheetLinks';

export type BookFilter = number | null | 'all';
export type CategoryFilter = number | null | 'all';
export type FreeIdea = IdeaResponse & { bookTitle: string };

interface Args {
  ideas: IdeaResponse[];
  sheets: SheetResponse[];
  books: BookResponse[];
}

/** Filtres de la page + données dérivées (cartes par fiche, notes libres, listes filtrées). */
export function useIdeasFilters({ ideas, sheets, books }: Args) {
  const [selectedBookId, setSelectedBookId] = useState<BookFilter>('all');
  const [selectedCategoryId, setSelectedCategoryId] = useState<CategoryFilter>('all');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<IdeaStatus | 'all'>('all');

  const normalizedQuery = foldText(search.trim());

  const cardsBySheet = useMemo(() => {
    const map = new Map<number, IdeaResponse[]>();
    for (const idea of ideas) {
      if (idea.sheetId == null) continue;
      const list = map.get(idea.sheetId);
      if (list) list.push(idea);
      else map.set(idea.sheetId, [idea]);
    }
    for (const list of map.values()) {
      list.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.id - b.id);
    }
    return map;
  }, [ideas]);

  const freeIdeas = useMemo<FreeIdea[]>(
    () =>
      ideas
        .filter((idea) => idea.sheetId == null)
        .map((idea) => ({
          ...idea,
          bookTitle: books.find((b) => b.id === idea.bookId)?.title ?? 'Roman non rattaché',
        })),
    [ideas, books],
  );

  const filteredSheets = useMemo(
    () =>
      sheets.filter((sheet) => {
        if (selectedCategoryId !== 'all' && (sheet.categoryId ?? null) !== selectedCategoryId) {
          return false;
        }
        const cards = cardsBySheet.get(sheet.id) ?? [];
        if (selectedBookId !== 'all' && bookOfSheet(cards) !== selectedBookId) return false;
        if (statusFilter !== 'all' && !cards.some((card) => card.status === statusFilter)) {
          return false;
        }
        if (normalizedQuery) {
          const matchesName = foldText(sheet.name).includes(normalizedQuery);
          const matchesCard = cards.some(
            (card) =>
              foldText(card.name).includes(normalizedQuery) ||
              foldText(card.description ?? '').includes(normalizedQuery),
          );
          if (!matchesName && !matchesCard) return false;
        }
        return true;
      }),
    [sheets, selectedCategoryId, selectedBookId, statusFilter, normalizedQuery, cardsBySheet],
  );

  const filteredFreeIdeas = useMemo(
    () =>
      freeIdeas.filter((idea) => {
        if (selectedCategoryId !== 'all' && (idea.categoryId ?? null) !== selectedCategoryId) {
          return false;
        }
        if (selectedBookId !== 'all' && (idea.bookId ?? null) !== selectedBookId) return false;
        if (statusFilter !== 'all' && idea.status !== statusFilter) return false;
        if (normalizedQuery) {
          const hay = foldText(`${idea.name} ${idea.description ?? ''} ${idea.bookTitle}`);
          if (!hay.includes(normalizedQuery)) return false;
        }
        return true;
      }),
    [freeIdeas, selectedCategoryId, selectedBookId, statusFilter, normalizedQuery],
  );

  return {
    selectedBookId,
    setSelectedBookId,
    selectedCategoryId,
    setSelectedCategoryId,
    search,
    setSearch,
    statusFilter,
    setStatusFilter,
    cardsBySheet,
    freeIdeas,
    filteredSheets,
    filteredFreeIdeas,
  };
}