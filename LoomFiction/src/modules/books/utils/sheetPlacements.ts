/**
 * Plan « fiches » : quelles fiches existantes sont placées sur quel arc, par roman.
 * Le graphe ne stocke que des RÉFÉRENCES (id de fiche) : aucune fiche n’est copiée ni modifiée.
 *
 * Stockage isolé dans ce module : pour passer à IndexedDB / au service hors-ligne,
 * il suffit de remplacer loadPlane / savePlane.
 */

export interface SheetPlacement {
  sheetId: number;
  arcId: number;
  arcType: 'official' | 'draft';
  /** Fiche dépliée sur le graphe (toutes ses duites visibles). */
  expanded?: boolean;
}

export interface SheetPlane {
  show: boolean;
  placements: SheetPlacement[];
}

const keyOf = (bookId: number) => `loomfiction:book:${bookId}:sheet-plane`;

const isPlacement = (value: unknown): value is SheetPlacement => {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.sheetId === 'number' &&
    typeof v.arcId === 'number' &&
    (v.arcType === 'official' || v.arcType === 'draft')
  );
};

export function loadPlane(bookId: number | null): SheetPlane {
  const empty: SheetPlane = { show: true, placements: [] };
  if (bookId == null) return empty;
  try {
    const raw = window.localStorage.getItem(keyOf(bookId));
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<SheetPlane>;
    return {
      show: parsed.show !== false,
      placements: Array.isArray(parsed.placements) ? parsed.placements.filter(isPlacement) : [],
    };
  } catch {
    return empty;
  }
}

export function savePlane(bookId: number | null, plane: SheetPlane): void {
  if (bookId == null) return;
  try {
    window.localStorage.setItem(keyOf(bookId), JSON.stringify(plane));
  } catch (err) {
    console.error('Impossible d’enregistrer le plan des fiches :', err);
  }
}