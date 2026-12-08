import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Arc, ArcLink, ChapterLink } from '../types/arc';
import { newTempId } from '../db/loomfictionDb';

/**
 * Arcs narratifs, leurs chapitres et leurs relations : base IndexedDB à part, 100 % locale.
 * Les ids viennent de newTempId() : uniques entre appareils, donc fusionnables par la synchro locale.
 */
interface ArcsDB extends DBSchema {
  arcs: { key: number; value: Arc; indexes: { by_book: number } };
  /** Ancien modèle (liens entre chapitres) : plus écrit, conservé pour ne rien perdre. */
  links: { key: number; value: ChapterLink; indexes: { by_book: number; by_arc: number } };
  arc_links: { key: number; value: ArcLink; indexes: { by_book: number } };
}

let dbPromise: Promise<IDBPDatabase<ArcsDB>> | null = null;

/** Exportée pour que la synchro locale garantisse que la base existe avec son schéma. */
export function getArcsDb() {
  if (!dbPromise) {
    dbPromise = openDB<ArcsDB>('loomfiction-arcs', 2, {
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

        // v1 → v2 : les chapitres reliés par un arc deviennent les chapitres de l'arc.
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

/** Un arc reçu d'un autre appareil (ancienne version) peut ne pas avoir tous les champs. */
const normalize = (arc: Arc): Arc => ({
  ...arc,
  synopsis: arc.synopsis ?? '',
  chapterIds: Array.isArray(arc.chapterIds) ? arc.chapterIds : [],
});

export const offlineArcService = {
  async getArcs(bookId: number): Promise<Arc[]> {
    const arcs = await (await getArcsDb()).getAllFromIndex('arcs', 'by_book', bookId);
    return arcs.map(normalize).sort((a, b) => a.id - b.id);
  },

  async getArcLinks(bookId: number): Promise<ArcLink[]> {
    return (await getArcsDb()).getAllFromIndex('arc_links', 'by_book', bookId);
  },

  /** Nombre d'arcs par roman (pastilles de la bibliothèque). */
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

  /** Ajoute ou retire un chapitre d'un arc. */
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

  /** À appeler quand un chapitre est supprimé : il disparaît de tous les arcs. */
  async removeChapterFromArcs(chapterId: number): Promise<void> {
    const db = await getArcsDb();
    const tx = db.transaction('arcs', 'readwrite');
    for (const raw of await tx.store.getAll()) {
      const arc = normalize(raw);
      if (arc.chapterIds.includes(chapterId)) {
        await tx.store.put({ ...arc, chapterIds: arc.chapterIds.filter((id) => id !== chapterId), updatedAt: now() });
      }
    }
    await tx.done;
  },

  /** Supprime l'arc, ses relations avec les autres arcs et d'éventuels anciens liens de chapitres. */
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

  /** Relie deux arcs ; renvoie null si cette relation (même sens) existe déjà. */
  async createArcLink(data: {
    bookId: number;
    fromArcId: number;
    toArcId: number;
    label?: string;
  }): Promise<ArcLink | null> {
    if (data.fromArcId === data.toArcId) return null;
    const db = await getArcsDb();
    const existing = await db.getAllFromIndex('arc_links', 'by_book', data.bookId);
    if (existing.some((l) => l.fromArcId === data.fromArcId && l.toArcId === data.toArcId)) return null;

    const stamp = now();
    const link: ArcLink = {
      id: newTempId(),
      bookId: data.bookId,
      fromArcId: data.fromArcId,
      toArcId: data.toArcId,
      label: (data.label ?? '').trim(),
      createdAt: stamp,
      updatedAt: stamp,
    };
    await db.add('arc_links', link);
    return link;
  },

  async updateArcLink(id: number, patch: { label?: string; swap?: boolean }): Promise<void> {
    const db = await getArcsDb();
    const current = await db.get('arc_links', id);
    if (!current) return;
    const next: ArcLink = {
      ...current,
      label: patch.label !== undefined ? patch.label.trim() : current.label,
      fromArcId: patch.swap ? current.toArcId : current.fromArcId,
      toArcId: patch.swap ? current.fromArcId : current.toArcId,
      updatedAt: now(),
    };
    await db.put('arc_links', next);
  },

  async removeArcLink(id: number): Promise<void> {
    await (await getArcsDb()).delete('arc_links', id);
  },

  /** À appeler quand un roman est supprimé. */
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