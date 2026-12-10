import type { DraftChapter, DraftChapterKind } from '../../../types/draft';

export const KIND_ORDER: DraftChapterKind[] = ['chapter', 'scene', 'idea'];

export const KIND_LABEL: Record<DraftChapterKind, string> = {
  chapter: 'Chapitre',
  scene: 'Scène',
  idea: 'Idée',
};

export const KIND_PLURAL: Record<DraftChapterKind, string> = {
  chapter: 'Chapitres',
  scene: 'Scènes',
  idea: 'Idées',
};

/** Phrase d’aide affichée dans l’atelier et l’éditeur. */
export const KIND_HINT: Record<DraftChapterKind, string> = {
  chapter: 'Un chapitre provisoire : un texte long, pas encore dans le roman.',
  scene: 'Une scène : un moment précis à écrire ou à placer plus tard.',
  idea: 'Une idée : une note rapide, sans obligation de la rattacher.',
};

/** Très court, pour les menus du graphe. */
export const KIND_SHORT: Record<DraftChapterKind, string> = {
  chapter: 'texte long',
  scene: 'un moment',
  idea: 'une note',
};

export const KIND_DEFAULT_TITLE: Record<DraftChapterKind, string> = {
  chapter: 'Nouveau chapitre provisoire',
  scene: 'Nouvelle scène',
  idea: 'Nouvelle idée',
};

export const countWords = (text: string): number => {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
};

export const excerpt = (text: string | null | undefined, max = 90): string => {
  const flat = (text ?? '').replace(/\s+/g, ' ').trim();
  return flat.length > max ? `${flat.slice(0, max).trimEnd()}…` : flat;
};
/** Pastille de couleur par nature, pour distinguer d’un coup d’œil chapitre / scène / idée. */
export const KIND_BADGE: Record<DraftChapterKind, string> = {
  chapter: 'bg-amber-900/60 text-amber-100',
  scene: 'bg-sky-900/60 text-sky-100',
  idea: 'bg-violet-900/55 text-violet-100',
};

export interface DraftTarget {
  arcId: number | null;
  arcType: 'official' | 'draft' | null;
}

/** Clé de rangement : « none », « draft:3 » ou « official:1 ». */
export const targetKeyOf = (item: Pick<DraftChapter, 'arcId' | 'arcType'>): string =>
  item.arcId != null && item.arcType ? `${item.arcType}:${item.arcId}` : 'none';

export const parseTarget = (key: string): DraftTarget => {
  const [type, id] = key.split(':');
  const arcId = Number(id);
  if ((type === 'official' || type === 'draft') && Number.isFinite(arcId)) {
    return { arcId, arcType: type };
  }
  return { arcId: null, arcType: null };
};