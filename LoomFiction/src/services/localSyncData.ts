import { openDB } from 'idb';
import type { LocalDatabaseSnapshot } from './localSync';
import { getDb } from '../db/loomfictionDb';
import { getSheetVersionsDb } from '../services/offlineSheetVersionService';
import { getArcsDb } from '../services/offlineArcService';

export const LOCAL_STORE_NAMES = [
  'books', 'chapters', 'chapterVersions', 'ideas', 'ideaVersions',
  'categories', 'sheets', 'outbox',
] as const;

interface TimestampedRecord {
  id?: number | string;
  key?: number;
  updatedAt?: string;
  createdAt?: string;
}

const MAIN_DB = 'LoomFiction';
const EXTRA_DATABASES = ['loomfiction-sheet-versions', 'loomfiction-arcs'];

async function ensureDatabases(): Promise<void> {
  await getDb();
  await getSheetVersionsDb();
  await getArcsDb();
}

function recordKey(record: Record<string, unknown>, fallbackIndex: number): string {
  if ('id' in record && record.id != null) return String(record.id);
  if ('key' in record && record.key != null) return `key:${String(record.key)}`;
  return `row:${fallbackIndex}`;
}

function recordTime(record: Record<string, unknown>): number {
  const candidate = record.updatedAt ?? record.updated_at ?? record.createdAt ?? record.created_at;
  if (typeof candidate === 'string') {
    const parsed = Date.parse(candidate);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

function mergeRecordList(local: unknown[], remote: unknown[], storeName: string): unknown[] {
  if (storeName === 'outbox') {
    const seen = new Set<string>();
    return [...local, ...remote].filter((item) => {
      if (typeof item !== 'object' || item === null) return false;
      const row = item as Record<string, unknown>;
      const signature = `${String(row.entity)}:${String(row.entityId)}:${String(row.type)}:${String(row.createdAt)}`;
      if (seen.has(signature)) return false;
      seen.add(signature);
      return true;
    });
  }

  const merged = new Map<string, unknown>();

  for (let index = 0; index < local.length; index += 1) {
    const item = local[index];
    if (typeof item === 'object' && item !== null) {
      merged.set(recordKey(item as Record<string, unknown>, index), item);
    }
  }

  remote.forEach((item, remoteIndex) => {
    if (typeof item !== 'object' || item === null) return;
    const row = item as TimestampedRecord & Record<string, unknown>;
    const key = recordKey(row, remoteIndex);
    const localItem = merged.get(key);

    if (!localItem || typeof localItem !== 'object' || localItem === null) {
      merged.set(key, item);
      return;
    }

    const localRow = localItem as TimestampedRecord & Record<string, unknown>;
    const remoteTime = recordTime(row);
    const localTime = recordTime(localRow);

    if (remoteTime > localTime) merged.set(key, item);
  });

  return [...merged.values()];
}

async function readKnownStores(): Promise<Record<string, unknown[]>> {
  await ensureDatabases();
  const result: Record<string, unknown[]> = {};

  const main = await openDB(MAIN_DB);
  for (const storeName of LOCAL_STORE_NAMES) {
    if (main.objectStoreNames.contains(storeName)) {
      result[storeName] = await main.getAll(storeName);
    }
  }
  main.close();

  for (const databaseName of EXTRA_DATABASES) {
    try {
      const database = await openDB(databaseName);
      for (const storeName of Array.from(database.objectStoreNames)) {
        result[`${databaseName}:${storeName}`] = await database.getAll(storeName);
      }
      database.close();
    } catch {
      // Une base locale optionnelle peut ne pas exister sur cet appareil.
    }
  }

  return result;
}

export async function exportLocalSnapshot(): Promise<LocalDatabaseSnapshot> {
  return {
    format: 'loomfiction-local-sync',
    version: 1,
    exportedAt: new Date().toISOString(),
    stores: await readKnownStores(),
  };
}

export async function mergeLocalSnapshot(remote: LocalDatabaseSnapshot): Promise<number> {
  if (remote.format !== 'loomfiction-local-sync' || remote.version !== 1) {
    throw new Error('Format de snapshot LoomFiction inconnu.');
  }

  await ensureDatabases();
  let mergedRecords = 0;

  for (const [storeName, remoteRows] of Object.entries(remote.stores)) {
    if (!Array.isArray(remoteRows)) continue;

    if (storeName.includes(':')) {
      const [databaseName, extraStoreName] = storeName.split(':', 2);
      if (!EXTRA_DATABASES.includes(databaseName)) continue;
      try {
        const database = await openDB(databaseName);
        if (!database.objectStoreNames.contains(extraStoreName)) {
          database.close();
          continue;
        }
        const transaction = database.transaction(extraStoreName, 'readwrite');
        const store = transaction.objectStore(extraStoreName);
        const localRows = await store.getAll();
        const merged = mergeRecordList(localRows, remoteRows, extraStoreName);
        for (const item of merged) {
          await store.put(item);
        }
        await transaction.done;
        database.close();
        mergedRecords += merged.length;
      } catch {
        // Ignore une ancienne base optionnelle.
      }
      continue;
    }

    if (!(LOCAL_STORE_NAMES as readonly string[]).includes(storeName)) continue;

    const database = await openDB(MAIN_DB);
    if (!database.objectStoreNames.contains(storeName)) {
      database.close();
      continue;
    }

    const transaction = database.transaction(storeName, 'readwrite');
    const store = transaction.objectStore(storeName);
    const localRows = await store.getAll();
    const merged = mergeRecordList(localRows, remoteRows, storeName);

    for (const item of merged) await store.put(item);

    await transaction.done;
    database.close();
    mergedRecords += merged.length;
  }

  window.dispatchEvent(new Event('loomfiction-local-sync-applied'));
  return mergedRecords;
}