export const collectionNames = [
  "invoices",
  "suppliers",
  "customers",
  "finance",
  "purchaseOrders",
  "users",
  "notifications",
  "settings",
  "auditLogs",
] as const;

export type CollectionName = (typeof collectionNames)[number];
export type RecordValue = string | number | boolean;

export interface LocalRecord {
  id: string;
  createdAt: string;
  updatedAt: string;
  values: Record<string, RecordValue>;
}

export type LocalDatabase = Record<CollectionName, LocalRecord[]>;
