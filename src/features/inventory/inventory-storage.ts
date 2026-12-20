import { z } from "zod";

const MOVEMENTS_KEY = "pharmacy-manager.inventory.movements.v1";
const STOCKTAKES_KEY = "pharmacy-manager.inventory.stocktakes.v1";

const allocationSchema = z.object({
  batchId: z.string().min(1),
  lotNumber: z.string(),
  quantity: z.number().finite().positive(),
});

const movementSchema = z.object({
  id: z.string().min(1),
  productId: z.string().min(1),
  productName: z.string().min(1),
  type: z.enum(["in", "out", "adjustment"]),
  quantity: z.number().finite().positive(),
  createdAt: z.string().datetime(),
  reason: z.string(),
  allocations: z.array(allocationSchema).min(1),
  supplierName: z.string().optional(),
  partyName: z.string().optional(),
  invoiceNumber: z.string().optional(),
  user: z.string().optional(),
});

const stocktakeCountSchema = z.object({
  productId: z.string().min(1),
  productName: z.string().min(1),
  batchId: z.string().min(1),
  lotNumber: z.string(),
  expectedQuantity: z.number().finite().nonnegative(),
  countedQuantity: z.number().finite().nonnegative(),
});

const stocktakeSchema = z.object({
  id: z.string().min(1),
  createdAt: z.string().datetime(),
  completedAt: z.string().datetime().optional(),
  status: z.enum(["draft", "completed"]),
  counts: z.array(stocktakeCountSchema),
});

export type InventoryMovement = z.infer<typeof movementSchema>;
export type StocktakeCount = z.infer<typeof stocktakeCountSchema>;
export type Stocktake = z.infer<typeof stocktakeSchema>;

function getStorage(): Storage {
  if (typeof window === "undefined") {
    throw new Error("ذخیره‌سازی انبار فقط در مرورگر در دسترس است.");
  }
  return window.localStorage;
}

function readList<T>(
  key: string,
  schema: z.ZodType<T[]>,
  invalidMessage: string,
): T[] {
  let raw: string | null;
  try {
    raw = getStorage().getItem(key);
  } catch {
    throw new Error("خواندن اطلاعات انبار از حافظه مرورگر ممکن نشد.");
  }

  if (raw === null) return [];

  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new Error("اطلاعات ذخیره‌شده انبار قابل خواندن نیست.");
  }

  const result = schema.safeParse(data);
  if (!result.success) throw new Error(invalidMessage);
  return result.data;
}

function writeList<T>(
  key: string,
  values: T[],
  schema: z.ZodType<T[]>,
  invalidMessage: string,
): void {
  const result = schema.safeParse(values);
  if (!result.success) throw new Error(invalidMessage);
  try {
    getStorage().setItem(key, JSON.stringify(result.data));
  } catch {
    throw new Error(
      "ذخیره اطلاعات انبار ممکن نشد؛ فضای مرورگر یا دسترسی ذخیره‌سازی را بررسی کنید.",
    );
  }
}

export function readInventoryMovements(): InventoryMovement[] {
  return readList(
    MOVEMENTS_KEY,
    z.array(movementSchema),
    "ساختار گردش‌های انبار ذخیره‌شده معتبر نیست.",
  );
}

export function writeInventoryMovements(
  movements: InventoryMovement[],
): void {
  writeList(
    MOVEMENTS_KEY,
    movements,
    z.array(movementSchema),
    "اطلاعات گردش انبار نامعتبر است و ذخیره نشد.",
  );
}

export function validateInventoryMovements(value: unknown): InventoryMovement[] {
  const result = z.array(movementSchema).safeParse(value);
  if (!result.success) {
    throw new Error("ساختار گردش‌های انبار در نسخه پشتیبان معتبر نیست.");
  }
  return result.data;
}

export function readStocktakes(): Stocktake[] {
  return readList(
    STOCKTAKES_KEY,
    z.array(stocktakeSchema),
    "ساختار جلسات انبارگردانی ذخیره‌شده معتبر نیست.",
  );
}

export function writeStocktakes(stocktakes: Stocktake[]): void {
  writeList(
    STOCKTAKES_KEY,
    stocktakes,
    z.array(stocktakeSchema),
    "اطلاعات انبارگردانی نامعتبر است و ذخیره نشد.",
  );
}

export function validateStocktakes(value: unknown): Stocktake[] {
  const result = z.array(stocktakeSchema).safeParse(value);
  if (!result.success) {
    throw new Error("ساختار انبارگردانی در نسخه پشتیبان معتبر نیست.");
  }
  return result.data;
}
