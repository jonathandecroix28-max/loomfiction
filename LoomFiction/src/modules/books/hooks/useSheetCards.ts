import { useCallback, useEffect, useState } from 'react';
import { offlineIdeaService } from '../../../services/offlineIdeaService';
import { useDataChanged } from '../../../hooks/useDataChanged';
import type { IdeaResponse } from '../../../types/idea';

export function useSheetCards() {
  const [cardsBySheet, setCardsBySheet] = useState<Map<number, IdeaResponse[]>>(() => new Map());

  const load = useCallback(async () => {
    try {
      const all = await offlineIdeaService.getAll();
      const map = new Map<number, IdeaResponse[]>();
      for (const idea of all ?? []) {
        if (typeof idea.sheetId !== 'number') continue;
        const list = map.get(idea.sheetId);
        if (list) list.push(idea);
        else map.set(idea.sheetId, [idea]);
      }
      for (const list of map.values()) {
        list.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.id - b.id);
      }
      setCardsBySheet(map);
    } catch (err) {
      console.error('Erreur de chargement des duites :', err);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useDataChanged(() => {
    void load();
  });

  return { cardsBySheet, refreshSheetCards: load };
}