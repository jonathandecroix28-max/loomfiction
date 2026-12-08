/** Un arc narratif d'un roman : sa couleur, un mini synopsis de l'histoire en cours, et ses chapitres. */
export interface Arc {
  id: number;
  bookId: number;
  name: string;
  color: string;
  /** Mini synopsis : où en est cet arc dans l'histoire ? */
  synopsis: string;
  /** Chapitres qui portent cet arc (un chapitre peut appartenir à plusieurs arcs). */
  chapterIds: number[];
  createdAt: string;
  updatedAt: string;
}

/** Relation orientée entre deux arcs (ex. « déclenche », « croise », « résout »). */
export interface ArcLink {
  id: number;
  bookId: number;
  fromArcId: number;
  toArcId: number;
  label: string;
  createdAt: string;
  updatedAt: string;
}

/** Ancien modèle (liens entre chapitres) : conservé en base, plus utilisé par l'interface. */
export interface ChapterLink {
  id: number;
  bookId: number;
  arcId: number;
  fromChapterId: number;
  toChapterId: number;
  createdAt: string;
}

export type GraphSelection = { type: 'arcLink'; id: number } | { type: 'chapter'; id: number };

export const ARC_PALETTE = [
  '#d97706',
  '#0284c7',
  '#059669',
  '#7c3aed',
  '#db2777',
  '#dc2626',
  '#65a30d',
  '#0d9488',
];