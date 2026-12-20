import { z } from "zod";
import {
  collectionNames,
  type CollectionName,
  type LocalDatabase,
  type LocalRecord,
  type RecordValue,
} from "../types/local-record";

const STORAGE_KEY = "pharmacy-manager.database.v1";
const recordValueSchema = z.union([
  z.string(),
  z.number().finite(),
  z.boolean(),
]);
const localRecordSchema = z.object({
  id: z.string().min(1),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  values: z.record(z.string(), recordValueSchema),
});

const databaseSchema = z.object(
  Object.fromEntries(
    collectionNames.map((name) => [name, z.array(localRecordSchema)]),
  ) as Record<CollectionName, z.ZodArray<typeof localRecordSchema>>,
);

function createEmptyDatabase(): LocalDatabase {
  return {
    invoices: [],
    suppliers: [],
    customers: [],
    finance: [],
    purchaseOrders: [],
    users: [],
    notifications: [],
    settings: [],
    auditLogs: [],
  };
}

export interface DatabaseSnapshot {
  database: LocalDatabase;
  error: string;
  isLoading: boolean;
}

const serverSnapshot: DatabaseSnapshot = {
  database: createEmptyDatabase(),
  error: "",
  isLoading: true,
};

const subscribers = new Set<() => void>();
let cachedToken: string | undefined;
let cachedSnapshot = serverSnapshot;

function getStorage(): Storage {
  if (typeof window === "undefined") {
    throw new Error("پایگاه داده محلی فقط در مرورگر در دسترس است.");
  }
  return window.localStorage;
}

function parseDatabase(raw: string | null): LocalDatabase {
  if (!raw) return createEmptyDatabase();
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new Error("اطلاعات محلی سامانه قابل خواندن نیست.");
  }
  const result = databaseSchema.safeParse(value);
  if (!result.success) {
    throw new Error("ساختار اطلاعات محلی سامانه معتبر نیست.");
  }
  return result.data;
}

export function readDatabase(): LocalDatabase {
  return parseDatabase(getStorage().getItem(STORAGE_KEY));
}

export function validateDatabase(value: unknown): LocalDatabase {
  const result = databaseSchema.safeParse(value);
  if (!result.success) {
    throw new Error("ساختار نسخه پشتیبان اطلاعات سامانه معتبر نیست.");
  }
  return result.data;
}

function publish(database: LocalDatabase): void {
  const raw = JSON.stringify(database);
  cachedToken = `value:${raw}`;
  cachedSnapshot = { database, error: "", isLoading: false };
  subscribers.forEach((subscriber) => subscriber());
}

export function getDatabaseSnapshot(): DatabaseSnapshot {
  try {
    const raw = getStorage().getItem(STORAGE_KEY);
    const token = `value:${raw ?? ""}`;
    if (cachedToken === token) return cachedSnapshot;
    const database = parseDatabase(raw);
    cachedToken = token;
    cachedSnapshot = { database, error: "", isLoading: false };
    return cachedSnapshot;
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "خواندن اطلاعات با خطای غیرمنتظره روبه‌رو شد.";
    const token = `error:${message}`;
    if (cachedToken === token) return cachedSnapshot;
    cachedToken = token;
    cachedSnapshot = {
      database: createEmptyDatabase(),
      error: message,
      isLoading: false,
    };
    return cachedSnapshot;
  }
}

export function getServerDatabaseSnapshot(): DatabaseSnapshot {
  return serverSnapshot;
}

export function subscribeToDatabase(subscriber: () => void): () => void {
  subscribers.add(subscriber);
  if (subscribers.size === 1 && typeof window !== "undefined") {
    window.addEventListener("storage", handleStorageChange);
  }
  return () => {
    subscribers.delete(subscriber);
    if (subscribers.size === 0 && typeof window !== "undefined") {
      window.removeEventListener("storage", handleStorageChange);
    }
  };
}

function handleStorageChange(): void {
  cachedToken = undefined;
  getDatabaseSnapshot();
  subscribers.forEach((subscriber) => subscriber());
}

export function writeDatabase(database: LocalDatabase): void {
  const validated = validateDatabase(database);
  getStorage().setItem(STORAGE_KEY, JSON.stringify(validated));
  publish(validated);
}

export function addRecord(
  collection: CollectionName,
  values: Record<string, RecordValue>,
): LocalRecord {
  const database = readDatabase();
  const timestamp = new Date().toISOString();
  const record: LocalRecord = {
    id: crypto.randomUUID(),
    createdAt: timestamp,
    updatedAt: timestamp,
    values,
  };
  const auditRecord = createAuditRecord(collection, "ایجاد", record);
  writeDatabase({
    ...database,
    [collection]: [record, ...database[collection]],
    auditLogs:
      collection === "auditLogs"
        ? database.auditLogs
        : [auditRecord, ...database.auditLogs],
  });
  return record;
}

export function updateRecord(
  collection: CollectionName,
  recordId: string,
  values: Record<string, RecordValue>,
): LocalRecord {
  const database = readDatabase();
  const record = database[collection].find((item) => item.id === recordId);
  if (!record) throw new Error("رکورد موردنظر پیدا نشد.");
  const updatedRecord = {
    ...record,
    values,
    updatedAt: new Date().toISOString(),
  };
  const auditRecord = createAuditRecord(collection, "ویرایش", updatedRecord);
  writeDatabase({
    ...database,
    [collection]: database[collection].map((item) =>
      item.id === recordId ? updatedRecord : item,
    ),
    auditLogs:
      collection === "auditLogs"
        ? database.auditLogs
        : [auditRecord, ...database.auditLogs],
  });
  return updatedRecord;
}

export function deleteRecord(
  collection: CollectionName,
  recordId: string,
): void {
  const database = readDatabase();
  if (!database[collection].some((item) => item.id === recordId)) {
    throw new Error("رکورد موردنظر پیدا نشد.");
  }
  const deletedRecord = database[collection].find(
    (item) => item.id === recordId,
  );
  if (!deletedRecord) throw new Error("رکورد موردنظر پیدا نشد.");
  const auditRecord = createAuditRecord(collection, "حذف", deletedRecord);
  writeDatabase({
    ...database,
    [collection]: database[collection].filter((item) => item.id !== recordId),
    auditLogs:
      collection === "auditLogs"
        ? database.auditLogs
        : [auditRecord, ...database.auditLogs],
  });
}

function createAuditRecord(
  collection: CollectionName,
  action: string,
  record: LocalRecord,
): LocalRecord {
  const role =
    typeof window !== "undefined"
      ? window.sessionStorage.getItem("pharmacy-manager.demo-role")
      : null;
  const actor = role === "employee" ? "کارمند داروخانه" : "مدیر سیستم";
  const description =
    record.values.name ??
    record.values.invoiceNumber ??
    record.values.orderNumber ??
    record.values.title ??
    record.values.username ??
    record.id;
  const now = new Date();
  const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const time = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}:${String(now.getSeconds()).padStart(2, "0")}`;

  return {
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    values: {
      actor,
      action,
      entity: collection,
      description: String(description),
      referenceId: record.id,
      date,
      time,
    },
  };
}
