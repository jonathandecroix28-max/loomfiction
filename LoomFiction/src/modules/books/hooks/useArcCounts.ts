import { useCallback, useEffect, useState } from 'react';
import { offlineArcService } from '../../../services/offlineArcService';
import { useDataChanged } from '../../../hooks/useDataChanged';

export function useArcCounts() {
  const [counts, setCounts] = useState<Map<number, number>>(new Map());

  const reload = useCallback(async () => {
    try {
      setCounts(await offlineArcService.getArcCounts());
    } catch (err) {
      console.error('Erreur de chargement des arcs :', err);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  useDataChanged(() => {
    void reload();
  });

  return useCallback((bookId: number) => counts.get(bookId) ?? 0, [counts]);
}