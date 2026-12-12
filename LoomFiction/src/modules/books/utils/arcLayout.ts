/**
 * Disposition libre dans la vue d’un arc : positions déplacées à la main et liens entre éléments
 * (chapitres, éléments brouillons, fiches). Stockage isolé ici : remplaçable par IndexedDB / service hors-ligne.
 *
 * scope = `${arcType}:${arcId}` ; nodeKey = `chapter:ID` | `draft:ID` | `sheet:ID`.
 */

export interface NodePos {
  x: number;
  y: number;
}

export interface ElementLink {
  id: string;
  scope: string;
  from: string;
  to: string;
}

export interface ArcLayout {
  /** Clé : `${scope}|${nodeKey}`. */
  positions: Record<string, NodePos>;
  links: ElementLink[];
}

const storageKey = (bookId: number) => `loomfiction:book:${bookId}:arc-layout`;

const isPos = (v: unknown): v is NodePos =>
  !!v && typeof v === 'object' && typeof (v as NodePos).x === 'number' && typeof (v as NodePos).y === 'number';

const isLink = (v: unknown): v is ElementLink => {
  if (!v || typeof v !== 'object') return false;
  const l = v as Record<string, unknown>;
  return typeof l.id === 'string' && typeof l.scope === 'string' && typeof l.from === 'string' && typeof l.to === 'string';
};

export function loadLayout(bookId: number | null): ArcLayout {
  const empty: ArcLayout = { positions: {}, links: [] };
  if (bookId == null) return empty;
  try {
    const raw = window.localStorage.getItem(storageKey(bookId));
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<ArcLayout>;
    const positions: Record<string, NodePos> = {};
    for (const [k, v] of Object.entries(parsed.positions ?? {})) if (isPos(v)) positions[k] = v;
    return { positions, links: Array.isArray(parsed.links) ? parsed.links.filter(isLink) : [] };
  } catch {
    return empty;
  }
}

export function saveLayout(bookId: number | null, layout: ArcLayout): void {
  if (bookId == null) return;
  try {
    window.localStorage.setItem(storageKey(bookId), JSON.stringify(layout));
  } catch (err) {
    console.error('Impossible d’enregistrer la disposition :', err);
  }
}

/** Positions d’un seul arc, indexées par nodeKey. */
export function scopedPositions(positions: Record<string, NodePos>, scope: string | null): Record<string, NodePos> {
  if (!scope) return {};
  const prefix = `${scope}|`;
  const out: Record<string, NodePos> = {};
  for (const [k, v] of Object.entries(positions)) if (k.startsWith(prefix)) out[k.slice(prefix.length)] = v;
  return out;
}

export const newLinkId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;