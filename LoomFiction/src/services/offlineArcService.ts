import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Arc, ArcLink, ArcLinkType, ChapterLink } from '../types/arc';
import type {
  DraftArc,
  DraftChapter,
  DraftArcLink,
  DraftLayerSettings,
} from '../types/draft';
import { newTempId } from '../db/loomfictionDb';

interface ArcsDB extends DBSchema {
  arcs: { key: number; value: Arc; indexes: { by_book: number } };
  links: { key: number; value: ChapterLink; indexes: { by_book: number; by_arc: number } };
  arc_links: { key: number; value: ArcLink; indexes: { by_book: number } };

  // Brouillons : conservés séparément des arcs et relations officiels.
  draft_arcs: { key: number; value: DraftArc; indexes: { by_book: number } };
  draft_chapters: {
    key: number;
    value: DraftChapter;
    indexes: { by_book: number; by_arc: number };
  };
  draft_arc_links: { key: number; value: DraftArcLink; indexes: { by_book: number } };
  draft_layer_settings: { key: number; value: DraftLayerSettings };
}

let dbPromise: Promise<IDBPDatabase<ArcsDB>> | null = null;

export function getArcsDb() {
  if (!dbPromise) {
    dbPromise = openDB<ArcsDB>('loomfiction-arcs', 3, {
      async upgrade(db, oldVersion, _newVersion, transaction) {
        if (!db.objectStoreNames.contains('arcs')) {
          db.createObjectStore('arcs', { keyPath: 'id' }).createIndex('by_book', 'bookId');
        }
        if (!db.objectStoreNames.contains('links')) {
          const links = db.createObjectStore('links', { keyPath: 'id' });
          links.createIndex('by_book', 'bookId');
          links.createIndex('by_arc', 'arcId');
        }
        if (!db.objectStoreNames.contains('arc_links')) {
          db.createObjectStore('arc_links', { keyPath: 'id' }).createIndex('by_book', 'bookId');
        }

        // v2 : normalisation des arcs et récupération des chapitres liés.
        if (oldVersion >= 1 && oldVersion < 2) {
          const oldLinks = await transaction.objectStore('links').getAll();
          const arcsStore = transaction.objectStore('arcs');
          for (const arc of await arcsStore.getAll()) {
            const ids = new Set<number>();
            for (const link of oldLinks) {
              if (link.arcId !== arc.id) continue;
              ids.add(link.fromChapterId);
              ids.add(link.toChapterId);
            }
            await arcsStore.put({ ...arc, synopsis: arc.synopsis ?? '', chapterIds: [...ids] });
          }
        }

        // v3 : stockage isolé des arcs, chapitres, relations et préférences brouillons.
        if (oldVersion < 3) {
          if (!db.objectStoreNames.contains('draft_arcs')) {
            db.createObjectStore('draft_arcs', { keyPath: 'id' }).createIndex('by_book', 'bookId');
          }
          if (!db.objectStoreNames.contains('draft_chapters')) {
            const draftChapters = db.createObjectStore('draft_chapters', { keyPath: 'id' });
            draftChapters.createIndex('by_book', 'bookId');
            draftChapters.createIndex('by_arc', 'arcId');
          }
          if (!db.objectStoreNames.contains('draft_arc_links')) {
            db.createObjectStore('draft_arc_links', { keyPath: 'id' }).createIndex('by_book', 'bookId');
          }
          if (!db.objectStoreNames.contains('draft_layer_settings')) {
            db.createObjectStore('draft_layer_settings', { keyPath: 'bookId' });
          }
        }
      },
      blocking(_current, _blocked, event) {
        (event.target as IDBDatabase).close();
        dbPromise = null;
      },
      terminated() {
        dbPromise = null;
      },
    }).catch((error) => {
      dbPromise = null;
      throw error;
    });
  }
  return dbPromise;
}

const now = () => new Date().toISOString();

const normalize = (arc: Arc): Arc => ({
  ...arc,
  synopsis: arc.synopsis ?? '',
  chapterIds: Array.isArray(arc.chapterIds) ? arc.chapterIds : [],
});

const normalizeLink = (link: ArcLink): ArcLink => ({
  ...link,
  type: link.type ?? 'then',
  label: link.label ?? '',
});

const isDirectional = (type: ArcLinkType) => type === 'then' || type === 'past';

export const offlineArcService = {
  async getArcs(bookId: number): Promise<Arc[]> {
    const arcs = await (await getArcsDb()).getAllFromIndex('arcs', 'by_book', bookId);
    return arcs.map(normalize).sort((a, b) => a.id - b.id);
  },

  async getArcLinks(bookId: number): Promise<ArcLink[]> {
    const links = await (await getArcsDb()).getAllFromIndex('arc_links', 'by_book', bookId);
    return links.map(normalizeLink);
  },

  async getArcCounts(): Promise<Map<number, number>> {
    const counts = new Map<number, number>();
    for (const arc of await (await getArcsDb()).getAll('arcs')) {
      counts.set(arc.bookId, (counts.get(arc.bookId) ?? 0) + 1);
    }
    return counts;
  },

  async createArc(data: { bookId: number; name: string; color: string; synopsis?: string }): Promise<Arc> {
    const stamp = now();
    const arc: Arc = {
      id: newTempId(),
      bookId: data.bookId,
      name: data.name.trim(),
      color: data.color,
      synopsis: (data.synopsis ?? '').trim(),
      chapterIds: [],
      createdAt: stamp,
      updatedAt: stamp,
    };
    await (await getArcsDb()).add('arcs', arc);
    return arc;
  },

  async updateArc(
    id: number,
    patch: { name?: string; color?: string; synopsis?: string },
  ): Promise<Arc | null> {
    const db = await getArcsDb();
    const current = await db.get('arcs', id);
    if (!current) return null;
    const base = normalize(current);
    const next: Arc = {
      ...base,
      name: patch.name?.trim() || base.name,
      color: patch.color ?? base.color,
      synopsis: patch.synopsis !== undefined ? patch.synopsis.trim() : base.synopsis,
      updatedAt: now(),
    };
    await db.put('arcs', next);
    return next;
  },

  async setArcPositions(positions: Record<number, { x: number; y: number }>): Promise<void> {
    const db = await getArcsDb();
    const tx = db.transaction('arcs', 'readwrite');
    for (const [key, position] of Object.entries(positions)) {
      const current = await tx.store.get(Number(key));
      if (current) {
        await tx.store.put({
          ...normalize(current),
          x: position.x,
          y: position.y,
          updatedAt: now(),
        });
      }
    }
    await tx.done;
  },

  async clearArcPositions(bookId: number): Promise<void> {
    const db = await getArcsDb();
    const tx = db.transaction('arcs', 'readwrite');
    for (const raw of await tx.store.index('by_book').getAll(bookId)) {
      const { x: _x, y: _y, ...rest } = normalize(raw);
      await tx.store.put({ ...rest, updatedAt: now() });
    }
    await tx.done;
  },

  async setChapterInArc(arcId: number, chapterId: number, included: boolean): Promise<void> {
    const db = await getArcsDb();
    const tx = db.transaction('arcs', 'readwrite');
    const current = await tx.store.get(arcId);
    if (current) {
      const arc = normalize(current);
      const set = new Set(arc.chapterIds);
      if (included) set.add(chapterId);
      else set.delete(chapterId);
      await tx.store.put({ ...arc, chapterIds: [...set], updatedAt: now() });
    }
    await tx.done;
  },

  async removeChapterFromArcs(chapterId: number): Promise<void> {
    const db = await getArcsDb();
    const tx = db.transaction('arcs', 'readwrite');
    for (const raw of await tx.store.getAll()) {
      const arc = normalize(raw);
      if (arc.chapterIds.includes(chapterId)) {
        await tx.store.put({
          ...arc,
          chapterIds: arc.chapterIds.filter((id) => id !== chapterId),
          updatedAt: now(),
        });
      }
    }
    await tx.done;
  },

  async removeArc(id: number): Promise<void> {
    const db = await getArcsDb();
    const tx = db.transaction(['arcs', 'arc_links', 'links'], 'readwrite');
    const arc = await tx.objectStore('arcs').get(id);
    if (arc) {
      const relations = await tx.objectStore('arc_links').index('by_book').getAll(arc.bookId);
      await Promise.all(
        relations
          .filter((r) => r.fromArcId === id || r.toArcId === id)
          .map((r) => tx.objectStore('arc_links').delete(r.id)),
      );
    }
    const legacy = await tx.objectStore('links').index('by_arc').getAllKeys(id);
    await Promise.all(legacy.map((key) => tx.objectStore('links').delete(key)));
    await tx.objectStore('arcs').delete(id);
    await tx.done;
  },

  async createArcLink(data: {
    bookId: number;
    fromArcId: number;
    toArcId: number;
    type?: ArcLinkType;
    label?: string;
  }): Promise<ArcLink | null> {
    if (data.fromArcId === data.toArcId) return null;
    const type = data.type ?? 'then';
    const db = await getArcsDb();
    const existing = (await db.getAllFromIndex('arc_links', 'by_book', data.bookId)).map(normalizeLink);
    const duplicate = existing.some((l) => {
      if (l.type !== type) return false;
      const same = l.fromArcId === data.fromArcId && l.toArcId === data.toArcId;
      const reverse = l.fromArcId === data.toArcId && l.toArcId === data.fromArcId;
      return isDirectional(type) ? same : same || reverse;
    });
    if (duplicate) return null;

    const stamp = now();
    const link: ArcLink = {
      id: newTempId(),
      bookId: data.bookId,
      fromArcId: data.fromArcId,
      toArcId: data.toArcId,
      type,
      label: (data.label ?? '').trim(),
      createdAt: stamp,
      updatedAt: stamp,
    };
    await db.add('arc_links', link);
    return link;
  },

  async updateArcLink(
    id: number,
    patch: { label?: string; swap?: boolean; type?: ArcLinkType },
  ): Promise<void> {
    const db = await getArcsDb();
    const raw = await db.get('arc_links', id);
    if (!raw) return;
    const current = normalizeLink(raw);
    const type = patch.type ?? current.type;
    const swap = patch.swap && isDirectional(type);
    await db.put('arc_links', {
      ...current,
      type,
      label: patch.label !== undefined ? patch.label.trim() : current.label,
      fromArcId: swap ? current.toArcId : current.fromArcId,
      toArcId: swap ? current.fromArcId : current.toArcId,
      updatedAt: now(),
    });
  },

  async removeArcLink(id: number): Promise<void> {
    await (await getArcsDb()).delete('arc_links', id);
  },

  async removeByBook(bookId: number): Promise<void> {
    const db = await getArcsDb();
    const tx = db.transaction(['arcs', 'arc_links', 'links'], 'readwrite');
    for (const name of ['arcs', 'arc_links', 'links'] as const) {
      const keys = await tx.objectStore(name).index('by_book').getAllKeys(bookId);
      await Promise.all(keys.map((key) => tx.objectStore(name).delete(key)));
    }
    await tx.done;
  },
};