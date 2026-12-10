export interface Arc {
  id: number;
  bookId: number;
  name: string;
  color: string;
  synopsis: string;
  chapterIds: number[];
  x?: number;
  y?: number;
  createdAt: string;
  updatedAt: string;
}


export type ArcLinkType = 'then' | 'parallel' | 'past' | 'related';

export interface ArcLinkTypeMeta {
  label: string;
  short: string;
  hint: string;
  directional: boolean;
}

export const ARC_LINK_ORDER: ArcLinkType[] = ['then', 'parallel', 'past', 'related'];

export const ARC_LINK_TYPES: Record<ArcLinkType, ArcLinkTypeMeta> = {
  then: { label: 'Puis', short: 'puis', hint: 'Le second arc se déroule après le premier.', directional: true },
  parallel: { label: 'En même temps', short: 'en même temps', hint: 'Les deux arcs se déroulent au même moment.', directional: false },
  past: { label: 'Dans son passé', short: 'passé', hint: 'Le second arc se déroule dans le passé du premier (flashback, origines).', directional: true },
  related: { label: 'Lié à', short: 'lié', hint: 'Les arcs se croisent ou s’influencent, sans ordre de temps.', directional: false },
};

export interface ArcLink {
  id: number;
  bookId: number;
  fromArcId: number;
  toArcId: number;
  type: ArcLinkType;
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