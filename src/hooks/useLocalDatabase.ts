"use client";

import { useCallback, useState, useSyncExternalStore } from "react";
import {
  addRecord,
  deleteRecord,
  getDatabaseSnapshot,
  getServerDatabaseSnapshot,
  subscribeToDatabase,
  updateRecord,
} from "../lib/local-database";
import type {
  CollectionName,
  LocalRecord,
  RecordValue,
} from "../types/local-record";

function errorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : "ذخیره اطلاعات با خطای غیرمنتظره روبه‌رو شد.";
}

export function useLocalDatabase() {
  const snapshot = useSyncExternalStore(
    subscribeToDatabase,
    getDatabaseSnapshot,
    getServerDatabaseSnapshot,
  );
  const [operationError, setOperationError] = useState("");

  const save = useCallback(
    (
      collection: CollectionName,
      values: Record<string, RecordValue>,
      record?: LocalRecord,
    ) => {
      try {
        const saved = record
          ? updateRecord(collection, record.id, values)
          : addRecord(collection, values);
        setOperationError("");
        return saved;
      } catch (error) {
        setOperationError(errorMessage(error));
        return null;
      }
    },
    [],
  );

  const remove = useCallback(
    (collection: CollectionName, recordId: string): boolean => {
      try {
        deleteRecord(collection, recordId);
        setOperationError("");
        return true;
      } catch (error) {
        setOperationError(errorMessage(error));
        return false;
      }
    },
    [],
  );

  const clearError = useCallback(() => setOperationError(""), []);

  return {
    database: snapshot.database,
    isLoading: snapshot.isLoading,
    error: operationError || snapshot.error,
    save,
    remove,
    clearError,
  };
}
