import { useCallback, useEffect, useState } from 'react';
import { offlineDraftService } from '../../../services/offlineDraftService';
import type { ArcLinkType } from '../../../types/arc';
import type {
  DraftArc,
  DraftArcLink,
  DraftBookData,
  DraftChapter,
  DraftChapterKind,
  DraftLayerSettings,
} from '../../../types/draft';

export function useBookDrafts(bookId: number | null) {
  const [draftData, setDraftData] = useState<DraftBookData | null>(null);
  const [isLoadingDrafts, setIsLoadingDrafts] = useState(false);

  const reloadDrafts = useCallback(async () => {
    if (bookId == null) {
      setDraftData(null);
      return;
    }
    setIsLoadingDrafts(true);
    try {
      const data = await offlineDraftService.getByBook(bookId);
      setDraftData(data);
    } catch (err) {
      console.error('Erreur de chargement des brouillons :', err);
    } finally {
      setIsLoadingDrafts(false);
    }
  }, [bookId]);

  useEffect(() => {
    void reloadDrafts();
  }, [reloadDrafts]);

  const updateLayerSettings = useCallback(
    async (patch: Partial<Omit<DraftLayerSettings, 'bookId' | 'updatedAt'>>) => {
      if (bookId == null) return;
      const updated = await offlineDraftService.updateLayerSettings(bookId, patch);
      setDraftData((current) => (current ? { ...current, layers: updated } : current));
    },
    [bookId],
  );

  const createDraftArc = useCallback(
    async (data: { name: string; color: string; synopsis?: string; x?: number; y?: number }) => {
      if (bookId == null) return null;
      const created = await offlineDraftService.createDraftArc({
        bookId,
        name: data.name,
        color: data.color,
        synopsis: data.synopsis ?? '',
        x: data.x,
        y: data.y,
      });
      await reloadDrafts();
      return created;
    },
    [bookId, reloadDrafts],
  );

  const updateDraftArc = useCallback(
    async (
      id: number,
      patch: Partial<Pick<DraftArc, 'name' | 'color' | 'synopsis' | 'x' | 'y'>>,
    ) => {
      const updated = await offlineDraftService.updateDraftArc(id, patch);
      if (updated) {
        setDraftData((current) =>
          current
            ? { ...current, arcs: current.arcs.map((a) => (a.id === id ? updated : a)) }
            : current,
        );
      }
      return updated;
    },
    [],
  );

  const deleteDraftArc = useCallback(
    async (id: number) => {
      await offlineDraftService.deleteDraftArc(id);
      await reloadDrafts();
    },
    [reloadDrafts],
  );

  const createDraftChapter = useCallback(
    async (data: {
      arcId?: number | null;
      arcType?: 'official' | 'draft' | null;
      kind?: DraftChapterKind;
      title?: string;
      content?: string;
    }) => {
      if (bookId == null) return null;
      const created = await offlineDraftService.createDraftChapter({
        bookId,
        arcId: data.arcId ?? null,
        arcType: data.arcType ?? null,
        kind: data.kind ?? 'chapter',
        title: data.title ?? '',
        content: data.content ?? '',
      });
      await reloadDrafts();
      return created;
    },
    [bookId, reloadDrafts],
  );

  const updateDraftChapter = useCallback(
    async (
      id: number,
      patch: Partial<Pick<DraftChapter, 'arcId' | 'arcType' | 'kind' | 'title' | 'content'>>,
    ) => {
      const updated = await offlineDraftService.updateDraftChapter(id, patch);
      if (updated) {
        setDraftData((current) =>
          current
            ? { ...current, chapters: current.chapters.map((c) => (c.id === id ? updated : c)) }
            : current,
        );
      }
      return updated;
    },
    [],
  );

  const deleteDraftChapter = useCallback(
    async (id: number) => {
      await offlineDraftService.deleteDraftChapter(id);
      await reloadDrafts();
    },
    [reloadDrafts],
  );

  const createDraftLink = useCallback(
    async (data: {
      fromArcId: number;
      fromArcType: 'official' | 'draft';
      toArcId: number;
      toArcType: 'official' | 'draft';
      type: ArcLinkType;
      label?: string;
    }) => {
      if (bookId == null) return null;
      const link = await offlineDraftService.createDraftLink({
        bookId,
        ...data,
      });
      if (link) await reloadDrafts();
      return link;
    },
    [bookId, reloadDrafts],
  );

  const updateDraftLink = useCallback(
    async (id: number, patch: Partial<Pick<DraftArcLink, 'label' | 'type'>>) => {
      const updated = await offlineDraftService.updateDraftLink(id, patch);
      if (updated) {
        setDraftData((current) =>
          current
            ? { ...current, links: current.links.map((l) => (l.id === id ? updated : l)) }
            : current,
        );
      }
      return updated;
    },
    [],
  );

  const deleteDraftLink = useCallback(
    async (id: number) => {
      await offlineDraftService.deleteDraftLink(id);
      await reloadDrafts();
    },
    [reloadDrafts],
  );

  return {
    draftData,
    isLoadingDrafts,
    reloadDrafts,
    updateLayerSettings,
    createDraftArc,
    updateDraftArc,
    deleteDraftArc,
    createDraftChapter,
    updateDraftChapter,
    deleteDraftChapter,
    createDraftLink,
    updateDraftLink,
    deleteDraftLink,
  };
}