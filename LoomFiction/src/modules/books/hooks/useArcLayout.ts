import { useState } from 'react';
import {
  loadLayout,
  newLinkId,
  saveLayout,
  type ArcLayout,
  type NodePos,
} from '../utils/arcLayout';

/** Disposition libre des éléments d’un roman : positions déplacées + liens entre éléments. */
export function useArcLayout(bookId: number | null) {
  const [state, setState] = useState<{ key: number | null; layout: ArcLayout }>(() => ({
    key: bookId,
    layout: loadLayout(bookId),
  }));
  const layout = state.key === bookId ? state.layout : loadLayout(bookId);

  const commit = (next: ArcLayout) => {
    saveLayout(bookId, next);
    setState({ key: bookId, layout: next });
  };

  const setPosition = (scope: string, nodeKey: string, pos: NodePos) =>
    commit({ ...layout, positions: { ...layout.positions, [`${scope}|${nodeKey}`]: pos } });

  /** Remet tous les éléments d’un arc à leur place automatique (les liens sont conservés). */
  const resetPositions = (scope: string) => {
    const prefix = `${scope}|`;
    const positions = Object.fromEntries(Object.entries(layout.positions).filter(([k]) => !k.startsWith(prefix)));
    commit({ ...layout, positions });
  };

  const addLink = (scope: string, from: string, to: string) => {
    if (from === to) return;
    const exists = layout.links.some(
      (l) => l.scope === scope && ((l.from === from && l.to === to) || (l.from === to && l.to === from)),
    );
    if (exists) return;
    commit({ ...layout, links: [...layout.links, { id: newLinkId(), scope, from, to }] });
  };

  const removeLink = (id: string) => commit({ ...layout, links: layout.links.filter((l) => l.id !== id) });

  return { positions: layout.positions, links: layout.links, setPosition, resetPositions, addLink, removeLink };
}