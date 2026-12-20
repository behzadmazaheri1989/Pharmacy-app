"use client";

import { useCallback, useState, useSyncExternalStore } from "react";
import {
  getProductsSnapshot,
  getServerProductsSnapshot,
  readProducts,
  subscribeToProducts,
  writeProducts,
} from "../lib/products-storage";
import type { Product } from "../types/product";

function getErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : "ذخیره‌سازی محصولات با خطای غیرمنتظره روبه‌رو شد.";
}

export function useProducts() {
  const snapshot = useSyncExternalStore(
    subscribeToProducts,
    getProductsSnapshot,
    getServerProductsSnapshot,
  );
  const [operationError, setOperationError] = useState("");

  const save = useCallback((product: Product) => {
    try {
      const currentProducts = readProducts();
      const existingProduct = currentProducts.some(
        (item) => item.id === product.id,
      );
      const nextProducts = existingProduct
        ? currentProducts.map((item) =>
            item.id === product.id ? product : item,
          )
        : [product, ...currentProducts];

      writeProducts(nextProducts);
      setOperationError("");
      return true;
    } catch (saveError) {
      setOperationError(getErrorMessage(saveError));
      return false;
    }
  }, []);

  const remove = useCallback((productId: string) => {
    try {
      const nextProducts = readProducts().filter(
        (product) => product.id !== productId,
      );
      writeProducts(nextProducts);
      setOperationError("");
      return true;
    } catch (removeError) {
      setOperationError(getErrorMessage(removeError));
      return false;
    }
  }, []);

  const clearError = useCallback(() => setOperationError(""), []);

  return {
    products: snapshot.products,
    isLoading: snapshot.isLoading,
    error: operationError || snapshot.error,
    save,
    remove,
    clearError,
  };
}
