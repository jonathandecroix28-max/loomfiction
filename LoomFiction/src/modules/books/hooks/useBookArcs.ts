import { useCallback, useEffect, useState } from 'react';
import { offlineArcService } from '../../../services/offlineArcService';
import type { Arc, ArcLink, ArcLinkType } from '../../../types/arc';

export function useBookArcs(bookId: number | null) {
  const [arcs, setArcs] = useState<Arc[]>([]);
  const [arcLinks, setArcLinks] = useState<ArcLink[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const reload = useCallback(async () => {
    if (bookId == null) return;
    try {
      const [nextArcs, nextLinks] = await Promise.all([
        offlineArcService.getArcs(bookId),
        offlineArcService.getArcLinks(bookId),
      ]);
      setArcs(nextArcs);
      setArcLinks(nextLinks);
    } catch (err) {
      console.error('Erreur de chargement des arcs :', err);
    } finally {
      setIsLoading(false);
    }
  }, [bookId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const createArc = async (data: { name: string; color: string; synopsis: string }) => {
    if (bookId == null) return null;
    const arc = await offlineArcService.createArc({ bookId, ...data });
    await reload();
    return arc;
  };

  const updateArc = async (id: number, patch: { name?: string; color?: string; synopsis?: string }) => {
    await offlineArcService.updateArc(id, patch);
    await reload();
  };

  const deleteArc = async (id: number) => {
    await offlineArcService.removeArc(id);
    await reload();
  };

  const setChapterInArc = async (arcId: number, chapterId: number, included: boolean) => {
    await offlineArcService.setChapterInArc(arcId, chapterId, included);
    await reload();
  };

  const createArcLink = async (fromArcId: number, toArcId: number, type: ArcLinkType) => {
    if (bookId == null) return null;
    const link = await offlineArcService.createArcLink({ bookId, fromArcId, toArcId, type });
    if (link) await reload();
    return link;
  };

  const updateArcLink = async (id: number, patch: { label?: string; swap?: boolean; type?: ArcLinkType }) => {
    await offlineArcService.updateArcLink(id, patch);
    await reload();
  };

  const deleteArcLink = async (id: number) => {
    await offlineArcService.removeArcLink(id);
    await reload();
  };

  const setPositions = async (positions: Record<number, { x: number; y: number }>) => {
    await offlineArcService.setArcPositions(positions);
    await reload();
  };

  const clearPositions = async () => {
    if (bookId == null) return;
    await offlineArcService.clearArcPositions(bookId);
    await reload();
  };

  return {
    arcs,
    arcLinks,
    isLoading,
    reload,
    createArc,
    updateArc,
    deleteArc,
    setChapterInArc,
    createArcLink,
    updateArcLink,
    deleteArcLink,
    setPositions,
    clearPositions,
  };
}

export type BookArcs = ReturnType<typeof useBookArcs>;