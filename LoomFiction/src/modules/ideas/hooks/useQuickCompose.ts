import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { offlineIdeaService } from '../../../services/offlineIdeaService';
import { offlineSheetService } from '../../../services/offlineSheetService';
import { useToast } from '../../../components/feedback/FeedbackProvider';
import { notifyDataChanged } from '../../../hooks/useDataChanged';
import { foldText } from '../../sheets/sheetLinks';
import { formatTextAsHtml } from '../utils/sheetText';
import type { CategoryResponse, CategoryUpsertRequest } from '../../../types/category';
import type { SheetResponse } from '../../../types/sheet';
import type { BookFilter, CategoryFilter } from './useIdeasFilters';

export type QuickComposeKind = 'category' | 'idea' | 'sheet';

export const CATEGORY_PALETTE = [
  '#d97706',
  '#b45309',
  '#059669',
  '#0284c7',
  '#7c3aed',
  '#db2777',
  '#dc2626',
  '#65a30d',
];

interface Args {
  categories: CategoryResponse[];
  createCategory: (data: CategoryUpsertRequest) => Promise<CategoryResponse[]>;
  selectedCategoryId: CategoryFilter;
  setSelectedCategoryId: (id: CategoryFilter) => void;
  selectedBookId: BookFilter;
  freeIdeasCount: number;
  sheets: SheetResponse[];
  refreshIdeas: () => unknown;
  refreshSheets: () => unknown;
  onSheetCreated: (sheet: SheetResponse) => void;
}

/** Barre de saisie rapide : catégorie, idée ou fiche en une ligne. */
export function useQuickCompose({
  categories,
  createCategory,
  selectedCategoryId,
  setSelectedCategoryId,
  selectedBookId,
  freeIdeasCount,
  sheets,
  refreshIdeas,
  refreshSheets,
  onSheetCreated,
}: Args) {
  const toast = useToast();
  const titleInputRef = useRef<HTMLInputElement>(null);

  const [kind, setKind] = useState<QuickComposeKind>('idea');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [categoryId, setCategoryId] = useState<number | ''>('');
  const [color, setColor] = useState(CATEGORY_PALETTE[0]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (categories.length === 0) return;
    setCategoryId((prev) => {
      if (prev !== '' && categories.some((c) => c.id === prev)) return prev;
      if (selectedCategoryId !== 'all' && selectedCategoryId !== null) return selectedCategoryId;
      return categories[0].id;
    });
  }, [categories, selectedCategoryId]);

  const focusTitle = useCallback(() => {
    requestAnimationFrame(() => titleInputRef.current?.focus());
  }, []);

  const canSubmit =
    kind === 'idea' ? Boolean(title.trim() || body.trim()) : Boolean(title.trim());

  const reset = () => {
    setTitle('');
    setBody('');
  };

  const submitCategory = async (name: string) => {
    if (categories.some((c) => foldText(c.name) === foldText(name))) {
      toast.error('Cette catégorie existe déjà.');
      return;
    }
    setSaving(true);
    try {
      const updated = await createCategory({ name, color });
      const created = updated.find((c) => foldText(c.name) === foldText(name));
      reset();
      if (created?.id != null) {
        setCategoryId(created.id);
        setSelectedCategoryId(created.id);
      }
      notifyDataChanged('ideas-loom');
      toast.success(`Catégorie « ${name} » créée`);
    } catch (err) {
      console.error('Erreur création catégorie rapide :', err);
      toast.error('Impossible de créer la catégorie.');
    } finally {
      setSaving(false);
    }
  };

  const submitIdea = async (name: string, text: string, targetCategoryId: number, targetBookId: number | null) => {
    const firstLine = (name || text.split('\n')[0] || '').trim();
    const ideaName = firstLine.length > 70 ? `${firstLine.slice(0, 67).trim()}…` : firstLine || 'Note rapide';

    setSaving(true);
    try {
      await offlineIdeaService.create({
        name: ideaName,
        description: formatTextAsHtml(text, sheets),
        categoryId: targetCategoryId,
        bookId: targetBookId,
        sheetId: null,
        status: 'draft',
        sortOrder: freeIdeasCount,
      });
      await refreshIdeas();
      reset();
      notifyDataChanged('ideas-loom');
      toast.success('Idée enregistrée dans les notes libres');
    } catch (err) {
      console.error('Erreur création idée rapide :', err);
      toast.error("Impossible d'enregistrer l'idée.");
    } finally {
      setSaving(false);
    }
  };

  const submitSheet = async (name: string, text: string, targetCategoryId: number, targetBookId: number | null) => {

    setSaving(true);
    try {
      const createdSheet = await offlineSheetService.create({ name, categoryId: targetCategoryId });

      const selectedCat = categories.find((c) => c.id === targetCategoryId);
      const templateLines = selectedCat?.template?.map((line) => line.trim()).filter(Boolean) ?? [];
      const lines = templateLines.length > 0 ? templateLines : ['Trame principale'];

      for (let i = 0; i < lines.length; i++) {
        await offlineIdeaService.create({
          name: lines[i],
          description: i === 0 ? formatTextAsHtml(text, sheets) : '',
          categoryId: targetCategoryId,
          sheetId: createdSheet.id,
          bookId: targetBookId,
          status: 'draft',
          sortOrder: i,
        });
      }

      await Promise.all([refreshIdeas(), refreshSheets()]);
      reset();
      onSheetCreated(createdSheet);
      notifyDataChanged('ideas-loom');
      toast.success(`Fiche « ${name} » tissée`);
    } catch (err) {
      console.error('Erreur création fiche rapide :', err);
      toast.error('Impossible de créer la fiche.');
    } finally {
      setSaving(false);
    }
  };

  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    if (saving || !canSubmit) return;

    const name = title.trim();
    const text = body.trim();

    if (kind === 'category') {
      await submitCategory(name);
      return;
    }

    const targetCategoryId =
      categoryId !== ''
        ? Number(categoryId)
        : selectedCategoryId !== 'all' && selectedCategoryId !== null
          ? Number(selectedCategoryId)
          : categories[0]?.id ?? null;
    const targetBookId = selectedBookId !== 'all' ? selectedBookId : null;

    // Une idée comme une fiche doit être rattachée à une catégorie.
    if (targetCategoryId == null) {
      toast.info('Créez d’abord une catégorie pour rattacher l’élément.');
      setKind('category');
      return;
    }

    if (kind === 'idea') await submitIdea(name, text, targetCategoryId, targetBookId);
    else await submitSheet(name, text, targetCategoryId, targetBookId);
  };

  return {
    kind,
    setKind,
    title,
    setTitle,
    body,
    setBody,
    categoryId,
    setCategoryId,
    color,
    setColor,
    saving,
    canSubmit,
    submit,
    titleInputRef,
    focusTitle,
  };
}

export type QuickCompose = ReturnType<typeof useQuickCompose>;