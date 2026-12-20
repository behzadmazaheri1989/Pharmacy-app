import { z } from "zod";
import { productCategories } from "../types/product";
import type { Product } from "../types/product";

const STORAGE_KEY = "pharmacy-manager.products.v1";

const batchSchema = z.object({
  id: z.string().min(1),
  lotNumber: z.string(),
  productionDate: z.string().regex(/^$|^\d{4}-\d{2}-\d{2}$/),
  expiryDate: z.string().regex(/^$|^\d{4}-\d{2}-\d{2}$/),
  quantity: z.number().finite().nonnegative(),
  purchasePrice: z.number().finite().nonnegative(),
  location: z.string(),
});

const productSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  genericName: z.string(),
  sku: z.string().min(1),
  barcode: z.string(),
  category: z.enum(productCategories),
  manufacturer: z.string(),
  supplier: z.string(),
  dosageForm: z.string(),
  strength: z.string(),
  unit: z.string().min(1),
  purchasePrice: z.number().finite().nonnegative(),
  salePrice: z.number().finite().nonnegative(),
  consumerPrice: z.number().finite().nonnegative(),
  taxPercent: z.number().finite().nonnegative(),
  minStock: z.number().finite().nonnegative(),
  maxStock: z.number().finite().nonnegative(),
  reorderPoint: z.number().finite().nonnegative(),
  batches: z.array(batchSchema),
  notes: z.string(),
  isActive: z.boolean(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

const productsSchema = z.array(productSchema);

export interface ProductsSnapshot {
  products: Product[];
  error: string;
  isLoading: boolean;
}

const serverSnapshot: ProductsSnapshot = {
  products: [],
  error: "",
  isLoading: true,
};

const subscribers = new Set<() => void>();
let cachedToken: string | undefined;
let cachedSnapshot: ProductsSnapshot = serverSnapshot;

function getStorage(): Storage {
  if (typeof window === "undefined") {
    throw new Error("ذخیره‌سازی محصولات فقط در مرورگر در دسترس است.");
  }

  return window.localStorage;
}

function parseProducts(rawProducts: string | null): Product[] {
  if (rawProducts === null) return [];

  let parsedProducts: unknown;
  try {
    parsedProducts = JSON.parse(rawProducts);
  } catch {
    throw new Error(
      "اطلاعات محصولات در مرورگر قابل خواندن نیست؛ داده‌های ذخیره‌شده را بررسی کنید.",
    );
  }

  const result = productsSchema.safeParse(parsedProducts);
  if (!result.success) {
    throw new Error(
      "ساختار اطلاعات محصولات ذخیره‌شده معتبر نیست؛ پیش از ادامه، داده‌ها را بررسی کنید.",
    );
  }

  return result.data;
}

export function validateProducts(value: unknown): Product[] {
  const result = productsSchema.safeParse(value);
  if (!result.success) {
    throw new Error("ساختار نسخه پشتیبان محصولات معتبر نیست.");
  }
  return result.data;
}

export function readProducts(): Product[] {
  return parseProducts(getStorage().getItem(STORAGE_KEY));
}

function publishSnapshot(token: string, snapshot: ProductsSnapshot): void {
  cachedToken = token;
  cachedSnapshot = snapshot;
  subscribers.forEach((subscriber) => subscriber());
}

function handleStorageChange(): void {
  cachedToken = undefined;
  getProductsSnapshot();
  subscribers.forEach((subscriber) => subscriber());
}

export function getProductsSnapshot(): ProductsSnapshot {
  try {
    const rawProducts = getStorage().getItem(STORAGE_KEY);
    const token = `value:${rawProducts ?? ""}`;
    if (cachedToken === token) return cachedSnapshot;
    cachedToken = token;
    cachedSnapshot = {
      products: parseProducts(rawProducts),
      error: "",
      isLoading: false,
    };
    return cachedSnapshot;
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "خواندن اطلاعات محصولات با خطای غیرمنتظره روبه‌رو شد.";
    const token = `error:${message}`;
    if (cachedToken === token) return cachedSnapshot;
    cachedToken = token;
    cachedSnapshot = { products: [], error: message, isLoading: false };
    return cachedSnapshot;
  }
}

export function getServerProductsSnapshot(): ProductsSnapshot {
  return serverSnapshot;
}

export function subscribeToProducts(subscriber: () => void): () => void {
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

export function writeProducts(products: Product[]): void {
  const validatedProducts = validateProducts(products);
  const rawProducts = JSON.stringify(validatedProducts);
  getStorage().setItem(STORAGE_KEY, rawProducts);
  publishSnapshot(`value:${rawProducts}`, {
    products: validatedProducts,
    error: "",
    isLoading: false,
  });
}
