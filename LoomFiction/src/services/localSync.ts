export interface LocalDatabaseSnapshot {
  format: 'loomfiction-local-sync';
  version: 1;
  exportedAt: string;
  stores: Record<string, unknown[]>;
}