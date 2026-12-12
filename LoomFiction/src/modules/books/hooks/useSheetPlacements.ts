import { useState } from 'react';
import { loadPlane, savePlane, type SheetPlacement, type SheetPlane } from '../utils/sheetPlacements';

/** Plan « fiches » d’un roman : visibilité + fiches placées sur les arcs. */
export function useSheetPlacements(bookId: number | null) {
  const [state, setState] = useState<{ key: number | null; plane: SheetPlane }>(() => ({
    key: bookId,
    plane: loadPlane(bookId),
  }));
  // Si on change de roman, on relit le stockage au lieu de garder l’état de l’ancien.
  const plane = state.key === bookId ? state.plane : loadPlane(bookId);

  const commit = (next: SheetPlane) => {
    savePlane(bookId, next);
    setState({ key: bookId, plane: next });
  };

  const same = (a: SheetPlacement, b: SheetPlacement) =>
    a.sheetId === b.sheetId && a.arcId === b.arcId && a.arcType === b.arcType;

  const toggle = (placement: SheetPlacement) => {
    const exists = plane.placements.some((p) => same(p, placement));
    commit({
      ...plane,
      placements: exists ? plane.placements.filter((p) => !same(p, placement)) : [...plane.placements, placement],
    });
  };

  const remove = (placement: SheetPlacement) =>
    commit({ ...plane, placements: plane.placements.filter((p) => !same(p, placement)) });

  const toggleExpanded = (placement: SheetPlacement) =>
    commit({
      ...plane,
      placements: plane.placements.map((p) => (same(p, placement) ? { ...p, expanded: !p.expanded } : p)),
    });

  const setShow = (show: boolean) => commit({ ...plane, show });

  return { show: plane.show, placements: plane.placements, toggle, remove, toggleExpanded, setShow };
}