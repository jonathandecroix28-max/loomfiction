import type { ArcLinkType } from './arc';

export type DraftArc = {
  id: number;
  bookId: number;
  name: string;
  color: string;
  synopsis: string;
  x?: number;
  y?: number;
  createdAt: string;
  updatedAt: string;
};

export type DraftChapterKind = 'chapter' | 'scene' | 'idea';

export type DraftChapter = {
  id: number;
  bookId: number;
  arcId: number | null;
  arcType: 'official' | 'draft' | null;
  kind: DraftChapterKind;
  title: string;
  content: string;
  x?: number;
  y?: number;
  createdAt: string;
  updatedAt: string;
};

export type DraftArcLink = {
  id: number;
  bookId: number;
  fromArcId: number;
  fromArcType: 'official' | 'draft';
  toArcId: number;
  toArcType: 'official' | 'draft';
  type: ArcLinkType;
  label: string;
  createdAt: string;
  updatedAt: string;
};

export type DraftLayerSettings = {
  bookId: number;
  showOfficialArcs: boolean;
  showDraftArcs: boolean;
  showDraftLinks: boolean;
  showOfficialChapters: boolean;
  showDraftChapters: boolean;
  showFreeIdeas: boolean;
  updatedAt: string;
};

export type DraftBookData = {
  arcs: DraftArc[];
  chapters: DraftChapter[];
  links: DraftArcLink[];
  layers: DraftLayerSettings;
};
