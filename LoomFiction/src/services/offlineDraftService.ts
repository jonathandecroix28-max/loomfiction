import { newTempId } from '../db/loomfictionDb';
import type { ArcLinkType } from '../types/arc';
import type {
  DraftArc,
  DraftChapter,
  DraftChapterKind,
  DraftArcLink,
  DraftLayerSettings,
  DraftBookData,
} from '../types/draft';
import { getArcsDb } from './offlineArcService';

const now = () => new Date().toISOString();

const DEFAULT_LAYERS = {
  showOfficialArcs: true,
  showDraftArcs: true,
  showDraftLinks: true,
  showOfficialChapters: true,
  showDraftChapters: true,
  showFreeIdeas: true,
} satisfies Omit<DraftLayerSettings, 'bookId' | 'updatedAt'>;

const normalizeArc = (arc: DraftArc): DraftArc => ({
  ...arc,
  name: arc.name ?? '',
  color: arc.color ?? '#64748b',
  synopsis: arc.synopsis ?? '',
});

const normalizeChapter = (chapter: DraftChapter): DraftChapter => ({
  ...chapter,
  arcId: chapter.arcId ?? null,
  arcType: chapter.arcType ?? null,
  kind: chapter.kind ?? 'chapter',
  title: chapter.title ?? '',
  content: chapter.content ?? '',
});

const normalizeLink = (link: DraftArcLink): DraftArcLink => ({
  ...link,
  label: link.label ?? '',
  type: link.type ?? 'then',
});

const isDirectional = (type: ArcLinkType) => type === 'then' || type === 'past';

function makeDefaultLayers(bookId: number): DraftLayerSettings {
  return { bookId, ...DEFAULT_LAYERS, updatedAt: now() };
}

export const offlineDraftService = {
  async getByBook(bookId: number): Promise<DraftBookData> {
    const db = await getArcsDb();
    const [arcs, chapters, links, savedLayers] = await Promise.all([
      db.getAllFromIndex('draft_arcs', 'by_book', bookId),
      db.getAllFromIndex('draft_chapters', 'by_book', bookId),
      db.getAllFromIndex('draft_arc_links', 'by_book', bookId),
      db.get('draft_layer_settings', bookId),
    ]);

    return {
      arcs: arcs.map(normalizeArc).sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
      chapters: chapters.map(normalizeChapter).sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
      links: links.map(normalizeLink),
      layers: savedLayers ?? makeDefaultLayers(bookId),
    };
  },

  async createDraftArc(data: {
    bookId: number;
    name?: string;
    color?: string;
    synopsis?: string;
    x?: number;
    y?: number;
  }): Promise<DraftArc> {
    const stamp = now();
    const arc: DraftArc = {
      id: newTempId(),
      bookId: data.bookId,
      name: (data.name ?? '').trim(),
      color: data.color ?? '#64748b',
      synopsis: (data.synopsis ?? '').trim(),
      ...(data.x !== undefined ? { x: data.x } : {}),
      ...(data.y !== undefined ? { y: data.y } : {}),
      createdAt: stamp,
      updatedAt: stamp,
    };
    await (await getArcsDb()).add('draft_arcs', arc);
    return arc;
  },

  async updateDraftArc(
    id: number,
    patch: Partial<Pick<DraftArc, 'name' | 'color' | 'synopsis' | 'x' | 'y'>>,
  ): Promise<DraftArc | null> {
    const db = await getArcsDb();
    const current = await db.get('draft_arcs', id);
    if (!current) return null;

    const next: DraftArc = {
      ...normalizeArc(current),
      ...(patch.name !== undefined ? { name: patch.name.trim() } : {}),
      ...(patch.color !== undefined ? { color: patch.color } : {}),
      ...(patch.synopsis !== undefined ? { synopsis: patch.synopsis } : {}),
      ...(patch.x !== undefined ? { x: patch.x } : {}),
      ...(patch.y !== undefined ? { y: patch.y } : {}),
      updatedAt: now(),
    };
    await db.put('draft_arcs', next);
    return next;
  },

  async deleteDraftArc(id: number): Promise<void> {
    const db = await getArcsDb();
    const arc = await db.get('draft_arcs', id);
    if (!arc) return;

    const tx = db.transaction(['draft_arcs', 'draft_chapters', 'draft_arc_links'], 'readwrite');
    const chapters = await tx.objectStore('draft_chapters').index('by_arc').getAll(id);
    await Promise.all(
      chapters
        .filter((chapter) => chapter.arcType === 'draft')
        .map((chapter) => tx.objectStore('draft_chapters').delete(chapter.id)),
    );

    const links = await tx.objectStore('draft_arc_links').index('by_book').getAll(arc.bookId);
    await Promise.all(
      links
        .filter((link) =>
          (link.fromArcType === 'draft' && link.fromArcId === id) ||
          (link.toArcType === 'draft' && link.toArcId === id),
        )
        .map((link) => tx.objectStore('draft_arc_links').delete(link.id)),
    );

    await tx.objectStore('draft_arcs').delete(id);
    await tx.done;
  },

  async createDraftChapter(data: {
    bookId: number;
    arcId?: number | null;
    arcType?: 'official' | 'draft' | null;
    kind?: DraftChapterKind;
    title?: string;
    content?: string;
    x?: number;
    y?: number;
  }): Promise<DraftChapter> {
    const stamp = now();
    const arcId = data.arcId ?? null;
    const chapter: DraftChapter = {
      id: newTempId(),
      bookId: data.bookId,
      arcId,
      arcType: arcId === null ? null : (data.arcType ?? 'official'),
      kind: data.kind ?? 'chapter',
      title: (data.title ?? '').trim(),
      content: data.content ?? '',
      ...(data.x !== undefined ? { x: data.x } : {}),
      ...(data.y !== undefined ? { y: data.y } : {}),
      createdAt: stamp,
      updatedAt: stamp,
    };
    await (await getArcsDb()).add('draft_chapters', chapter);
    return chapter;
  },

  async updateDraftChapter(
    id: number,
    patch: Partial<Pick<DraftChapter, 'arcId' | 'arcType' | 'kind' | 'title' | 'content' | 'x' | 'y'>>,
  ): Promise<DraftChapter | null> {
    const db = await getArcsDb();
    const current = await db.get('draft_chapters', id);
    if (!current) return null;

    const nextArcId = patch.arcId !== undefined ? patch.arcId : current.arcId;
    const next: DraftChapter = {
      ...normalizeChapter(current),
      ...(patch.arcId !== undefined ? { arcId: patch.arcId } : {}),
      ...(patch.arcType !== undefined ? { arcType: patch.arcType } : {}),
      ...(patch.arcId !== undefined && patch.arcId === null ? { arcType: null } : {}),
      ...(patch.kind !== undefined ? { kind: patch.kind } : {}),
      ...(patch.title !== undefined ? { title: patch.title.trim() } : {}),
      ...(patch.content !== undefined ? { content: patch.content } : {}),
      ...(patch.x !== undefined ? { x: patch.x } : {}),
      ...(patch.y !== undefined ? { y: patch.y } : {}),
      arcType: nextArcId === null ? null : (patch.arcType ?? current.arcType ?? 'official'),
      updatedAt: now(),
    };
    await db.put('draft_chapters', next);
    return next;
  },

  async deleteDraftChapter(id: number): Promise<void> {
    await (await getArcsDb()).delete('draft_chapters', id);
  },

  async createDraftLink(data: {
    bookId: number;
    fromArcId: number;
    fromArcType: 'official' | 'draft';
    toArcId: number;
    toArcType: 'official' | 'draft';
    type?: ArcLinkType;
    label?: string;
  }): Promise<DraftArcLink | null> {
    if (
      data.fromArcId === data.toArcId &&
      data.fromArcType === data.toArcType
    ) return null;

    const type = data.type ?? 'then';
    const db = await getArcsDb();
    const existing = (await db.getAllFromIndex('draft_arc_links', 'by_book', data.bookId))
      .map(normalizeLink);
    const duplicate = existing.some((link) => {
      if (
        link.type !== type ||
        link.fromArcType !== data.fromArcType ||
        link.toArcType !== data.toArcType
      ) return false;

      const same = link.fromArcId === data.fromArcId && link.toArcId === data.toArcId;
      const reverse =
        link.fromArcId === data.toArcId && link.toArcId === data.fromArcId;
      return isDirectional(type) ? same : same || reverse;
    });
    if (duplicate) return null;

    const stamp = now();
    const link: DraftArcLink = {
      id: newTempId(),
      bookId: data.bookId,
      fromArcId: data.fromArcId,
      fromArcType: data.fromArcType,
      toArcId: data.toArcId,
      toArcType: data.toArcType,
      type,
      label: (data.label ?? '').trim(),
      createdAt: stamp,
      updatedAt: stamp,
    };
    await db.add('draft_arc_links', link);
    return link;
  },

  async updateDraftLink(
    id: number,
    patch: Partial<Pick<DraftArcLink, 'label' | 'type'>>,
  ): Promise<DraftArcLink | null> {
    const db = await getArcsDb();
    const current = await db.get('draft_arc_links', id);
    if (!current) return null;
    const next = {
      ...normalizeLink(current),
      ...(patch.label !== undefined ? { label: patch.label.trim() } : {}),
      ...(patch.type !== undefined ? { type: patch.type } : {}),
      updatedAt: now(),
    };
    await db.put('draft_arc_links', next);
    return next;
  },

  async deleteDraftLink(id: number): Promise<void> {
    await (await getArcsDb()).delete('draft_arc_links', id);
  },

  async updateLayerSettings(
    bookId: number,
    patch: Partial<Omit<DraftLayerSettings, 'bookId' | 'updatedAt'>>,
  ): Promise<DraftLayerSettings> {
    const db = await getArcsDb();
    const current = await db.get('draft_layer_settings', bookId);
    const next: DraftLayerSettings = {
      ...(current ?? makeDefaultLayers(bookId)),
      ...patch,
      bookId,
      updatedAt: now(),
    };
    await db.put('draft_layer_settings', next);
    return next;
  },

  async removeByBook(bookId: number): Promise<void> {
    const db = await getArcsDb();
    const tx = db.transaction(
      ['draft_arcs', 'draft_chapters', 'draft_arc_links', 'draft_layer_settings'],
      'readwrite',
    );

    for (const storeName of ['draft_arcs', 'draft_chapters', 'draft_arc_links'] as const) {
      const keys = await tx.objectStore(storeName).index('by_book').getAllKeys(bookId);
      await Promise.all(keys.map((key) => tx.objectStore(storeName).delete(key)));
    }
    await tx.objectStore('draft_layer_settings').delete(bookId);
    await tx.done;
  },
};
