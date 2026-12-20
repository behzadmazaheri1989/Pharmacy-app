"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  Archive,
  ArrowDownToLine,
  ArrowUpFromLine,
  Boxes,
  CalendarDays,
  CircleAlert,
  ClipboardCheck,
  History,
  PackageSearch,
  Plus,
  RotateCcw,
  Search,
} from "lucide-react";
import { readProducts, writeProducts } from "../../lib/products-storage";
import { initializeDemoData } from "../../lib/demo-data";
import type { Product, ProductBatch } from "../../types/product";
import { useProducts } from "../../hooks/useProducts";
import { useDemoRole } from "../../hooks/useDemoRole";
import { useLocalDatabase } from "../../hooks/useLocalDatabase";
import {
  AdvancedFilters,
  emptyAdvancedFilters,
  type AdvancedFilterValues,
} from "../workspace/advanced-filters";
import {
  readInventoryMovements,
  readStocktakes,
  writeInventoryMovements,
  writeStocktakes,
  type InventoryMovement,
  type Stocktake,
  type StocktakeCount,
} from "./inventory-storage";
import styles from "./inventory-view.module.css";

type ViewTab = "stock" | "movement" | "history" | "count";
type StockFilter = "all" | "low" | "expiry";

const numberFormatter = new Intl.NumberFormat("fa-IR");
const dayMs = 86_400_000;

function formatNumber(value: number): string {
  return numberFormatter.format(value);
}

function formatDate(value: string): string {
  if (!value) return "نامشخص";
  const date = new Date(`${value}T12:00:00`);
  if (Number.isNaN(date.getTime())) return "نامشخص";
  return new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

function todayDate(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function getExpiryDays(expiryDate: string): number | undefined {
  if (!expiryDate) return undefined;
  const expiry = new Date(`${expiryDate}T00:00:00`);
  if (Number.isNaN(expiry.getTime())) return undefined;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.ceil((expiry.getTime() - today.getTime()) / dayMs);
}

function getStock(product: Product): number {
  return product.batches.reduce((total, batch) => total + batch.quantity, 0);
}

function makeId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;
}

function getBatchKey(productId: string, batchId: string): string {
  return `${productId}:${batchId}`;
}

function getEligibleBatches(product: Product, currentDate: string): ProductBatch[] {
  return product.batches
    .filter(
      (batch) =>
        batch.quantity > 0 &&
        (!batch.expiryDate || batch.expiryDate >= currentDate),
    )
    .sort((a, b) => {
      if (!a.expiryDate) return b.expiryDate ? 1 : 0;
      if (!b.expiryDate) return -1;
      return a.expiryDate.localeCompare(b.expiryDate);
    });
}

function getAllocations(
  product: Product,
  quantity: number,
  currentDate: string,
): InventoryMovement["allocations"] {
  let remaining = quantity;
  const allocations: InventoryMovement["allocations"] = [];
  for (const batch of getEligibleBatches(product, currentDate)) {
    if (remaining <= 0) break;
    const allocated = Math.min(batch.quantity, remaining);
    allocations.push({
      batchId: batch.id,
      lotNumber: batch.lotNumber,
      quantity: allocated,
    });
    remaining -= allocated;
  }
  return allocations;
}

function ErrorMessage({
  message,
  onDismiss,
}: {
  message: string;
  onDismiss: () => void;
}) {
  if (!message) return null;
  return (
    <div className={styles.inventoryError} role="alert">
      <CircleAlert aria-hidden="true" size={18} />
      <span>{message}</span>
      <button
        aria-label="بستن پیام خطا"
        className={styles.inventoryDismiss}
        onClick={onDismiss}
        type="button"
      >
        ×
      </button>
    </div>
  );
}

function EmptyState({
  icon,
  title,
  description,
}: {
  icon: "archive" | "search";
  title: string;
  description: string;
}) {
  return (
    <div className={styles.inventoryEmpty}>
      <span className={styles.inventoryEmptyIcon}>
        {icon === "archive" ? (
          <Archive aria-hidden="true" size={24} />
        ) : (
          <PackageSearch aria-hidden="true" size={24} />
        )}
      </span>
      <h3>{title}</h3>
      <p>{description}</p>
    </div>
  );
}

export function InventoryView() {
  const { products, isLoading, error: productError, clearError: clearProductError } =
    useProducts();
  const { database } = useLocalDatabase();
  const { role } = useDemoRole();
  const [tab, setTab] = useState<ViewTab>("stock");
  const [stockFilter, setStockFilter] = useState<StockFilter>("all");
  const [search, setSearch] = useState("");
  const [movementSearch, setMovementSearch] = useState("");
  const [filters, setFilters] =
    useState<AdvancedFilterValues>(emptyAdvancedFilters);
  const [movements, setMovements] = useState<InventoryMovement[]>([]);
  const [stocktakes, setStocktakes] = useState<Stocktake[]>([]);
  const [inventoryError, setInventoryError] = useState("");
  const [isModuleLoading, setIsModuleLoading] = useState(true);
  const [movementType, setMovementType] = useState<"in" | "out">("in");
  const [selectedProductId, setSelectedProductId] = useState("");
  const [movementQuantity, setMovementQuantity] = useState("");
  const [movementReason, setMovementReason] = useState("");
  const [lotNumber, setLotNumber] = useState("");
  const [productionDate, setProductionDate] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [location, setLocation] = useState("");
  const [purchasePrice, setPurchasePrice] = useState("");
  const [isSavingMovement, setIsSavingMovement] = useState(false);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      try {
        initializeDemoData();
        setMovements(readInventoryMovements());
        setStocktakes(readStocktakes());
      } catch (error) {
        setInventoryError(
          error instanceof Error
            ? error.message
            : "خواندن اطلاعات انبار با خطای غیرمنتظره روبه‌رو شد.",
        );
      } finally {
        setIsModuleLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const effectiveSelectedProductId =
    selectedProductId || products[0]?.id || "";
  const selectedProduct = products.find(
    (product) => product.id === effectiveSelectedProductId,
  );
  const currentDate = todayDate();
  const requestedQuantity = Number(movementQuantity);
  const eligibleQuantity = selectedProduct
    ? getEligibleBatches(selectedProduct, currentDate).reduce(
        (total, batch) => total + batch.quantity,
        0,
      )
    : 0;
  const shortage =
    movementType === "out" &&
    requestedQuantity > 0 &&
    requestedQuantity > eligibleQuantity
      ? requestedQuantity - eligibleQuantity
      : 0;
  const outgoingAllocations =
    selectedProduct && requestedQuantity > 0
      ? getAllocations(selectedProduct, requestedQuantity, currentDate)
      : [];

  const visibleProducts = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return products
      .filter((product) => {
        if (stockFilter === "low" && getStock(product) > product.minStock) {
          return false;
        }
        if (
          stockFilter === "expiry" &&
          !product.batches.some((batch) => {
            const days = getExpiryDays(batch.expiryDate);
            return batch.quantity > 0 && days !== undefined && days <= 90;
          })
        ) {
          return false;
        }
        if (!query) return true;
        return [product.name, product.genericName, product.sku, product.barcode]
          .some((value) => value.toLocaleLowerCase().includes(query));
      })
      .filter((product) =>
        filters.supplier === "all" || product.supplier === filters.supplier,
      )
      .filter((product) =>
        filters.manufacturer === "all" ||
        product.manufacturer === filters.manufacturer,
      )
      .filter((product) =>
        filters.category === "all" || product.category === filters.category,
      )
      .filter((product) =>
        filters.productType === "all" ||
        product.dosageForm === filters.productType,
      )
      .filter((product) => {
        const stock = getStock(product);
        if (filters.stockStatus === "ناموجود" && stock > 0) return false;
        if (filters.stockStatus === "زیر حداقل" && (stock <= 0 || stock > product.minStock)) return false;
        if (filters.stockStatus === "موجود" && stock <= 0) return false;
        if (filters.expiryFrom || filters.expiryTo) {
          return product.batches.some((batch) =>
            batch.expiryDate &&
            (!filters.expiryFrom || batch.expiryDate >= filters.expiryFrom) &&
            (!filters.expiryTo || batch.expiryDate <= filters.expiryTo),
          );
        }
        return true;
      })
      .sort((a, b) => a.name.localeCompare(b.name, "fa"));
  }, [filters, products, search, stockFilter]);

  const activeStocktake = stocktakes.find((session) => session.status === "draft");
  const activeProducts = products.filter((product) => product.isActive);
  const totalUnits = activeProducts.reduce(
    (total, product) => total + getStock(product),
    0,
  );
  const lowStockProducts = activeProducts.filter(
    (product) => getStock(product) <= product.minStock,
  ).length;
  const expiringBatchCount = activeProducts.reduce(
    (total, product) =>
      total +
      product.batches.filter((batch) => {
        const days = getExpiryDays(batch.expiryDate);
        return batch.quantity > 0 && days !== undefined && days <= 90;
      }).length,
    0,
  );

  function dismissError() {
    setInventoryError("");
    clearProductError();
  }

  function persistStocktake(nextStocktakes: Stocktake[]) {
    writeStocktakes(nextStocktakes);
    setStocktakes(nextStocktakes);
  }

  function handleMovementSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setInventoryError("");
    if (!selectedProduct) {
      setInventoryError("ابتدا یک محصول معتبر انتخاب کنید.");
      return;
    }
    if (!Number.isFinite(requestedQuantity) || requestedQuantity <= 0) {
      setInventoryError("تعداد باید عددی بزرگ‌تر از صفر باشد.");
      return;
    }
    if (movementType === "out" && shortage > 0) {
      setInventoryError(
        `موجودی قابل برداشت کافی نیست؛ ${formatNumber(shortage)} ${selectedProduct.unit} کسری دارید.`,
      );
      return;
    }
    if (
      movementType === "in" &&
      (!lotNumber.trim() ||
        !location.trim() ||
        (productionDate && productionDate > currentDate) ||
        (productionDate && expiryDate && productionDate > expiryDate) ||
        (expiryDate && expiryDate < currentDate))
    ) {
      setInventoryError(
        expiryDate && expiryDate < currentDate
          ? "تاریخ انقضای سری ساخت ورودی نمی‌تواند گذشته باشد."
          : productionDate && productionDate > currentDate
            ? "تاریخ تولید نمی‌تواند در آینده باشد."
            : productionDate && expiryDate && productionDate > expiryDate
              ? "تاریخ تولید باید پیش از تاریخ انقضا باشد."
          : "برای ورود کالا، شماره سری ساخت و محل نگهداری را وارد کنید.",
      );
      return;
    }

    setIsSavingMovement(true);
    let originalProducts: Product[] = [];
    let originalMovements: InventoryMovement[] = [];
    try {
      originalProducts = readProducts();
      originalMovements = readInventoryMovements();
      const currentProduct = originalProducts.find(
        (product) => product.id === selectedProduct.id,
      );
      if (!currentProduct) throw new Error("محصول انتخاب‌شده دیگر در فهرست نیست.");

      let updatedProduct: Product;
      let allocations: InventoryMovement["allocations"];
      if (movementType === "in") {
        const batch: ProductBatch = {
          id: makeId(),
          lotNumber: lotNumber.trim(),
          productionDate,
          expiryDate,
          quantity: requestedQuantity,
          purchasePrice: purchasePrice ? Number(purchasePrice) : currentProduct.purchasePrice,
          location: location.trim(),
        };
        if (!Number.isFinite(batch.purchasePrice) || batch.purchasePrice < 0) {
          throw new Error("قیمت خرید باید عددی صفر یا بزرگ‌تر باشد.");
        }
        updatedProduct = {
          ...currentProduct,
          batches: [...currentProduct.batches, batch],
          updatedAt: new Date().toISOString(),
        };
        allocations = [
          { batchId: batch.id, lotNumber: batch.lotNumber, quantity: requestedQuantity },
        ];
      } else {
        const freshEligible = getEligibleBatches(currentProduct, currentDate);
        const freshAvailable = freshEligible.reduce(
          (total, batch) => total + batch.quantity,
          0,
        );
        if (requestedQuantity > freshAvailable) {
          throw new Error(
            `موجودی قابل برداشت کافی نیست؛ ${formatNumber(requestedQuantity - freshAvailable)} ${currentProduct.unit} کسری دارید.`,
          );
        }
        allocations = getAllocations(currentProduct, requestedQuantity, currentDate);
        const quantities = new Map(
          allocations.map((allocation) => [allocation.batchId, allocation.quantity]),
        );
        updatedProduct = {
          ...currentProduct,
          batches: currentProduct.batches.map((batch) => ({
            ...batch,
            quantity: batch.quantity - (quantities.get(batch.id) ?? 0),
          })),
          updatedAt: new Date().toISOString(),
        };
      }

      const movement: InventoryMovement = {
        id: makeId(),
        productId: currentProduct.id,
        productName: currentProduct.name,
        type: movementType,
        quantity: requestedQuantity,
        createdAt: new Date().toISOString(),
        reason: movementReason.trim() || (movementType === "in" ? "ورود کالا" : "خروج کالا"),
        allocations,
        user: role === "admin" ? "مدیر سیستم" : "کارمند داروخانه",
      };
      writeProducts(
        originalProducts.map((product) =>
          product.id === updatedProduct.id ? updatedProduct : product,
        ),
      );
      try {
        const nextMovements = [movement, ...originalMovements];
        writeInventoryMovements(nextMovements);
        setMovements(nextMovements);
      } catch (saveError) {
        writeProducts(originalProducts);
        throw saveError;
      }

      setMovementQuantity("");
      setMovementReason("");
      setLotNumber("");
      setProductionDate("");
      setExpiryDate("");
      setLocation("");
      setPurchasePrice("");
    } catch (error) {
      setInventoryError(
        error instanceof Error
          ? error.message
          : "ثبت گردش انبار با خطای غیرمنتظره روبه‌رو شد.",
      );
    } finally {
      setIsSavingMovement(false);
    }
  }

  function startStocktake() {
    setInventoryError("");
    const counts: StocktakeCount[] = products.flatMap((product) =>
      product.batches.map((batch) => ({
        productId: product.id,
        productName: product.name,
        batchId: batch.id,
        lotNumber: batch.lotNumber,
        expectedQuantity: batch.quantity,
        countedQuantity: batch.quantity,
      })),
    );
    if (counts.length === 0) {
      setInventoryError("برای شروع انبارگردانی، ابتدا محصول و سری ساخت ثبت کنید.");
      return;
    }
    const nextSession: Stocktake = {
      id: makeId(),
      createdAt: new Date().toISOString(),
      status: "draft",
      counts,
    };
    try {
      persistStocktake([nextSession, ...stocktakes]);
    } catch (error) {
      setInventoryError(
        error instanceof Error
          ? error.message
          : "ذخیره جلسه انبارگردانی ممکن نشد.",
      );
    }
  }

  function updateStocktakeCount(
    productId: string,
    batchId: string,
    value: string,
  ) {
    if (!activeStocktake) return;
    const countedQuantity = value === "" ? 0 : Number(value);
    if (!Number.isFinite(countedQuantity) || countedQuantity < 0) {
      setInventoryError("موجودی شمارش‌شده باید صفر یا بیشتر باشد.");
      return;
    }
    const nextStocktakes = stocktakes.map((session) =>
      session.id === activeStocktake.id
        ? {
            ...session,
            counts: session.counts.map((count) =>
              count.productId === productId && count.batchId === batchId
                ? { ...count, countedQuantity }
                : count,
            ),
          }
        : session,
    );
    try {
      persistStocktake(nextStocktakes);
      setInventoryError("");
    } catch (error) {
      setInventoryError(
        error instanceof Error
          ? error.message
          : "ذخیره شمارش انبار ممکن نشد.",
      );
    }
  }

  function completeStocktake() {
    if (!activeStocktake) return;
    setInventoryError("");
    let originalProducts: Product[] = [];
    let originalMovements: InventoryMovement[] = [];
    try {
      originalProducts = readProducts();
      originalMovements = readInventoryMovements();
      const countsByBatch = new Map(
        activeStocktake.counts.map((count) => [
          getBatchKey(count.productId, count.batchId),
          count,
        ]),
      );
      const seenBatches = new Set<string>();
      const updatedProducts = originalProducts.map((product) => ({
        ...product,
        batches: product.batches.map((batch) => {
          const batchKey = getBatchKey(product.id, batch.id);
          const count = countsByBatch.get(batchKey);
          if (!count) return batch;
          seenBatches.add(batchKey);
          if (batch.quantity !== count.expectedQuantity) {
            throw new Error(
              `موجودی سری ساخت «${count.lotNumber || count.productName}» از زمان شروع جلسه تغییر کرده؛ برای جلوگیری از بازنویسی، جلسه جدید بسازید.`,
            );
          }
          return { ...batch, quantity: count.countedQuantity };
        }),
        updatedAt: new Date().toISOString(),
      }));
      if (seenBatches.size !== activeStocktake.counts.length) {
        throw new Error("یک یا چند سری ساخت از زمان شروع انبارگردانی تغییر کرده‌اند؛ جلسه جدید بسازید.");
      }

      const adjustmentMovements: InventoryMovement[] = activeStocktake.counts.flatMap(
        (count) => {
          const difference = count.countedQuantity - count.expectedQuantity;
          if (difference === 0) return [];
          return [{
            id: makeId(),
            productId: count.productId,
            productName: count.productName,
            type: "adjustment" as const,
            quantity: Math.abs(difference),
            createdAt: new Date().toISOString(),
            reason: "اصلاح موجودی بر اساس انبارگردانی",
            allocations: [{
              batchId: count.batchId,
              lotNumber: count.lotNumber,
              quantity: Math.abs(difference),
            }],
            user: role === "admin" ? "مدیر سیستم" : "کارمند داروخانه",
          }];
        },
      );

      const nextStocktakes = stocktakes.map((session) =>
        session.id === activeStocktake.id
          ? { ...session, status: "completed" as const, completedAt: new Date().toISOString() }
          : session,
      );
      writeProducts(updatedProducts);
      try {
        writeInventoryMovements([...adjustmentMovements, ...originalMovements]);
        writeStocktakes(nextStocktakes);
        setMovements([...adjustmentMovements, ...originalMovements]);
        setStocktakes(nextStocktakes);
      } catch (saveError) {
        writeProducts(originalProducts);
        writeInventoryMovements(originalMovements);
        throw saveError;
      }
    } catch (error) {
      setInventoryError(
        error instanceof Error
          ? error.message
          : "اعمال انبارگردانی با خطای غیرمنتظره روبه‌رو شد.",
      );
    }
  }

  const sortedMovements = [...movements].sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt),
  );
  const visibleMovements = sortedMovements.filter((movement) => {
    const product = products.find((item) => item.id === movement.productId);
    const query = movementSearch.trim().toLocaleLowerCase();
    const relatedInvoice = database.invoices.find((invoice) =>
      (movement.invoiceNumber &&
        [invoice.values.invoiceNumber, invoice.values.referenceNumber].some(
          (number) => String(number ?? "") === movement.invoiceNumber,
        )) ||
      [invoice.values.invoiceNumber, invoice.values.referenceNumber].some(
        (number) => Boolean(number) && movement.reason.includes(String(number)),
      ),
    );
    const relatedOrder = database.purchaseOrders.find((order) =>
      Boolean(order.values.orderNumber) &&
      movement.reason.includes(String(order.values.orderNumber)),
    );
    const companyNames = [
      movement.supplierName,
      movement.partyName,
      relatedInvoice?.values.supplierName,
      relatedInvoice?.values.partyName,
      relatedInvoice?.values.customerName,
      relatedOrder?.values.supplierName,
      product?.supplier,
    ].map((name) => String(name ?? "")).join(" ").toLocaleLowerCase();
    return (
      (!query ||
        `${movement.productName} ${movement.reason}`.toLocaleLowerCase().includes(query)) &&
      (!filters.from || movement.createdAt.slice(0, 10) >= filters.from) &&
      (!filters.to || movement.createdAt.slice(0, 10) <= filters.to) &&
      (filters.operationType === "all" ||
        (filters.operationType === "ورود" && movement.type === "in") ||
        (filters.operationType === "خروج" && movement.type === "out") ||
        (filters.operationType === "اصلاح موجودی" && movement.type === "adjustment")) &&
      (filters.product === "all" ||
        movement.productName === filters.product ||
        product?.name === filters.product) &&
      (!filters.invoiceNumber ||
        movement.invoiceNumber?.toLocaleLowerCase().includes(filters.invoiceNumber.toLocaleLowerCase()) ||
        movement.reason.toLocaleLowerCase().includes(filters.invoiceNumber.toLocaleLowerCase())) &&
      (!filters.companyName ||
        companyNames.includes(filters.companyName.trim().toLocaleLowerCase())) &&
      (filters.user === "all" || movement.user === filters.user) &&
      (filters.supplier === "all" ||
        movement.supplierName === filters.supplier ||
        product?.supplier === filters.supplier) &&
      (filters.manufacturer === "all" || product?.manufacturer === filters.manufacturer) &&
      (filters.category === "all" || product?.category === filters.category)
    );
  });

  return (
    <main className={styles.inventoryRoot} dir="rtl">
      <header className={styles.inventoryHeader}>
        <div>
          <div className={styles.inventoryBreadcrumb}>
            <span>مدیریت</span>
            <span aria-hidden="true">/</span>
            <strong>انبار</strong>
          </div>
          <h1>مدیریت انبار</h1>
          <p>موجودی سری ساخت‌ها، ورود و خروج کالا و انبارگردانی را مدیریت کنید.</p>
        </div>
        <button
          className={styles.inventoryPrimaryButton}
          onClick={() => setTab("movement")}
          type="button"
        >
          <Plus aria-hidden="true" size={17} />
          ثبت گردش جدید
        </button>
      </header>

      <ErrorMessage
        message={inventoryError || productError}
        onDismiss={dismissError}
      />

      <section aria-label="خلاصه انبار" className={styles.inventorySummary}>
        <article className={styles.inventorySummaryCard}>
          <span className={`${styles.inventorySummaryIcon} ${styles.inventoryIconGreen}`}>
            <Boxes aria-hidden="true" size={19} />
          </span>
          <span className={styles.inventorySummaryLabel}>موجودی کل</span>
          <strong>{isLoading ? "—" : formatNumber(totalUnits)}</strong>
          <small>واحد از محصولات فعال</small>
        </article>
        <article className={styles.inventorySummaryCard}>
          <span className={`${styles.inventorySummaryIcon} ${styles.inventoryIconAmber}`}>
            <CircleAlert aria-hidden="true" size={19} />
          </span>
          <span className={styles.inventorySummaryLabel}>زیر حداقل موجودی</span>
          <strong>{isLoading ? "—" : formatNumber(lowStockProducts)}</strong>
          <small>محصول نیازمند بررسی</small>
        </article>
        <article className={styles.inventorySummaryCard}>
          <span className={`${styles.inventorySummaryIcon} ${styles.inventoryIconRed}`}>
            <CalendarDays aria-hidden="true" size={19} />
          </span>
          <span className={styles.inventorySummaryLabel}>سری ساخت در معرض انقضا</span>
          <strong>{isLoading ? "—" : formatNumber(expiringBatchCount)}</strong>
          <small>تا ۹۰ روز آینده یا منقضی</small>
        </article>
      </section>

      <nav aria-label="بخش‌های انبار" className={styles.inventoryTabs}>
        {([
          ["stock", "موجودی سری ساخت‌ها", Boxes],
          ["movement", "ثبت ورود و خروج", RotateCcw],
          ["history", "گردش‌های انبار", History],
          ["count", "انبارگردانی", ClipboardCheck],
        ] as const).map(([key, label, Icon]) => (
          <button
            aria-pressed={tab === key}
            className={`${styles.inventoryTab} ${tab === key ? styles.inventoryTabActive : ""}`}
            key={key}
            onClick={() => setTab(key)}
            type="button"
          >
            <Icon aria-hidden="true" size={17} />
            {label}
          </button>
        ))}
      </nav>

      {tab === "stock" && (
        <section aria-label="موجودی سری ساخت‌ها" className={styles.inventoryPanel}>
          <div className={styles.inventoryPanelHeading}>
            <div>
              <h2>موجودی سری ساخت‌ها</h2>
              <p>موجودی هر سری ساخت را جداگانه بررسی کنید.</p>
            </div>
            <div className={styles.inventoryToolbar}>
              <label className={styles.inventorySearch}>
                <Search aria-hidden="true" size={17} />
                <span className={styles.inventoryVisuallyHidden}>جست‌وجوی محصول</span>
                <input
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="نام، کد یا بارکد..."
                  value={search}
                />
              </label>
              <label className={styles.inventoryFilterLabel}>
                <span className={styles.inventoryVisuallyHidden}>فیلتر موجودی</span>
                <select
                  onChange={(event) => setStockFilter(event.target.value as StockFilter)}
                  value={stockFilter}
                >
                  <option value="all">همه محصولات</option>
                  <option value="low">زیر حداقل موجودی</option>
                  <option value="expiry">در معرض انقضا</option>
                </select>
              </label>
            </div>
          </div>
          <div className="inventory-advanced-filter-wrap">
            <AdvancedFilters
              onChange={setFilters}
              products={products}
              show={["supplier", "manufacturer", "category", "productType", "stockStatus", "expiry"]}
              values={filters}
            />
          </div>
          {isLoading || isModuleLoading ? (
            <div className={styles.inventoryLoading} role="status">در حال بارگذاری اطلاعات انبار…</div>
          ) : visibleProducts.length === 0 ? (
            <EmptyState
              description={
                products.length === 0
                  ? "پس از ثبت محصول و سری ساخت، موجودی آن در این بخش نمایش داده می‌شود."
                  : "عبارت جست‌وجو یا فیلتر انتخاب‌شده را تغییر دهید."
              }
              icon={products.length === 0 ? "archive" : "search"}
              title={products.length === 0 ? "هنوز محصولی ثبت نشده" : "موردی پیدا نشد"}
            />
          ) : (
            <div className={styles.inventoryTableWrap}>
              <table className={styles.inventoryTable}>
                <thead>
                  <tr>
                    <th scope="col">محصول / سری ساخت</th>
                    <th scope="col">موجودی</th>
                    <th scope="col">تاریخ انقضا</th>
                    <th scope="col">محل نگهداری</th>
                    <th scope="col">وضعیت</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleProducts.map((product) => (
                    product.batches.length > 0 ? (
                      product.batches.map((batch) => {
                        const days = getExpiryDays(batch.expiryDate);
                        const expired = days !== undefined && days < 0;
                        const soon = days !== undefined && days >= 0 && days <= 90;
                        return (
                          <tr key={`${product.id}-${batch.id}`}>
                            <td>
                              <strong>{product.name}</strong>
                              <span className={styles.inventorySubtext}>
                                سری ساخت {batch.lotNumber || "بدون شماره"}
                              </span>
                            </td>
                            <td>
                              <strong>{formatNumber(batch.quantity)} {product.unit}</strong>
                              <span className={styles.inventorySubtext}>
                                حداقل {formatNumber(product.minStock)} {product.unit}
                              </span>
                            </td>
                            <td>
                              <span className={expired ? styles.inventoryTextDanger : soon ? styles.inventoryTextWarning : ""}>
                                {formatDate(batch.expiryDate)}
                              </span>
                            </td>
                            <td>{batch.location || "—"}</td>
                            <td>
                              {batch.quantity <= 0 ? (
                                <span className={`${styles.inventoryStatus} ${styles.inventoryStatusOut}`}>ناموجود</span>
                              ) : expired ? (
                                <span className={`${styles.inventoryStatus} ${styles.inventoryStatusOut}`}>منقضی‌شده</span>
                              ) : soon ? (
                                <span className={`${styles.inventoryStatus} ${styles.inventoryStatusWarning}`}>نزدیک انقضا</span>
                              ) : getStock(product) <= product.minStock ? (
                                <span className={`${styles.inventoryStatus} ${styles.inventoryStatusWarning}`}>موجودی کم</span>
                              ) : (
                                <span className={`${styles.inventoryStatus} ${styles.inventoryStatusOkay}`}>موجود</span>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr key={product.id}>
                        <td>
                          <strong>{product.name}</strong>
                          <span className={styles.inventorySubtext}>سری ساخت ثبت نشده</span>
                        </td>
                        <td>۰ {product.unit}</td>
                        <td>—</td>
                        <td>—</td>
                        <td>
                          <span className={`${styles.inventoryStatus} ${styles.inventoryStatusOut}`}>ناموجود</span>
                        </td>
                      </tr>
                    )
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {tab === "movement" && (
        <section aria-label="ثبت ورود یا خروج کالا" className={styles.inventoryPanel}>
          <div className={styles.inventoryPanelHeading}>
            <div>
              <h2>ثبت گردش انبار</h2>
              <p>خروجی کالا بر اساس تاریخ انقضای نزدیک‌تر از سری ساخت‌ها کسر می‌شود.</p>
            </div>
          </div>
          {products.length === 0 ? (
            <EmptyState
              description="برای ثبت گردش، ابتدا باید محصولی در فهرست محصولات داشته باشید."
              icon="archive"
              title="محصولی برای ثبت گردش وجود ندارد"
            />
          ) : (
            <form className={styles.inventoryForm} onSubmit={handleMovementSubmit}>
              <fieldset className={styles.inventoryTypeFieldset}>
                <legend>نوع گردش</legend>
                <label className={`${styles.inventoryTypeOption} ${movementType === "in" ? styles.inventoryTypeSelected : ""}`}>
                  <input
                    checked={movementType === "in"}
                    name="movementType"
                    onChange={() => setMovementType("in")}
                    type="radio"
                    value="in"
                  />
                  <ArrowDownToLine aria-hidden="true" size={19} />
                  <span><strong>ورود کالا</strong><small>افزایش موجودی سری ساخت جدید</small></span>
                </label>
                <label className={`${styles.inventoryTypeOption} ${movementType === "out" ? styles.inventoryTypeSelected : ""}`}>
                  <input
                    checked={movementType === "out"}
                    name="movementType"
                    onChange={() => setMovementType("out")}
                    type="radio"
                    value="out"
                  />
                  <ArrowUpFromLine aria-hidden="true" size={19} />
                  <span><strong>خروج کالا</strong><small>کسر موجودی با اولویت FEFO</small></span>
                </label>
              </fieldset>

              <div className={styles.inventoryFormGrid}>
                <label className={styles.inventoryField}>
                  <span>محصول <b aria-hidden="true">*</b></span>
                  <select
                    onChange={(event) => setSelectedProductId(event.target.value)}
                    required
                    value={effectiveSelectedProductId}
                  >
                    {products.map((product) => (
                      <option key={product.id} value={product.id}>{product.name} ({product.sku})</option>
                    ))}
                  </select>
                </label>
                <label className={styles.inventoryField}>
                  <span>تعداد ({selectedProduct?.unit || "واحد"}) <b aria-hidden="true">*</b></span>
                  <input
                    min="0.01"
                    onChange={(event) => setMovementQuantity(event.target.value)}
                    required
                    step="any"
                    type="number"
                    value={movementQuantity}
                  />
                </label>
                {movementType === "in" ? (
                  <>
                    <label className={styles.inventoryField}>
                      <span>شماره سری ساخت <b aria-hidden="true">*</b></span>
                      <input
                        onChange={(event) => setLotNumber(event.target.value)}
                        required
                        value={lotNumber}
                      />
                    </label>
                    <label className={styles.inventoryField}>
                      <span>محل نگهداری <b aria-hidden="true">*</b></span>
                      <input
                        onChange={(event) => setLocation(event.target.value)}
                        required
                        value={location}
                      />
                    </label>
                    <label className={styles.inventoryField}>
                      <span>تاریخ تولید</span>
                      <input
                        max={expiryDate && expiryDate < currentDate ? expiryDate : currentDate}
                        onChange={(event) => setProductionDate(event.target.value)}
                        type="date"
                        value={productionDate}
                      />
                    </label>
                    <label className={styles.inventoryField}>
                      <span>تاریخ انقضا</span>
                      <input
                        min={productionDate || currentDate}
                        onChange={(event) => setExpiryDate(event.target.value)}
                        type="date"
                        value={expiryDate}
                      />
                    </label>
                    <label className={styles.inventoryField}>
                      <span>قیمت خرید هر واحد (تومان)</span>
                      <input
                        min="0"
                        onChange={(event) => setPurchasePrice(event.target.value)}
                        step="any"
                        type="number"
                        value={purchasePrice}
                      />
                    </label>
                  </>
                ) : (
                  <div className={styles.inventoryAvailability}>
                    <span>موجودی قابل برداشت (غیرمنقضی)</span>
                    <strong>{formatNumber(eligibleQuantity)} {selectedProduct?.unit || "واحد"}</strong>
                    {shortage > 0 && (
                      <span className={styles.inventoryShortage} role="status">
                        کسری موجودی: {formatNumber(shortage)} {selectedProduct?.unit}
                      </span>
                    )}
                  </div>
                )}
                <label className={`${styles.inventoryField} ${styles.inventoryFieldWide}`}>
                  <span>توضیحات</span>
                  <input
                    onChange={(event) => setMovementReason(event.target.value)}
                    placeholder="برای مثال: خرید از تامین‌کننده"
                    value={movementReason}
                  />
                </label>
              </div>

              {movementType === "out" && requestedQuantity > 0 && outgoingAllocations.length > 0 && (
                <div className={styles.inventoryAllocation}>
                  <strong>پیش‌نمایش تخصیص FEFO</strong>
                  <span>سری ساخت‌های با انقضای نزدیک‌تر در اولویت هستند.</span>
                  <ul>
                    {outgoingAllocations.map((allocation) => {
                      const batch = selectedProduct?.batches.find((item) => item.id === allocation.batchId);
                      return (
                        <li key={allocation.batchId}>
                          <span>{allocation.lotNumber || "بدون شماره"} · انقضا {formatDate(batch?.expiryDate ?? "")}</span>
                          <strong>{formatNumber(allocation.quantity)} {selectedProduct?.unit}</strong>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
              {movementType === "out" && eligibleQuantity === 0 && (
                <p className={styles.inventoryHint} role="status">
                  سری ساخت غیرمنقضی و دارای موجودی برای خروج پیدا نشد.
                </p>
              )}

              <div className={styles.inventoryFormActions}>
                <button
                  className={styles.inventoryPrimaryButton}
                  disabled={isSavingMovement || (movementType === "out" && shortage > 0)}
                  type="submit"
                >
                  {movementType === "in" ? <ArrowDownToLine aria-hidden="true" size={17} /> : <ArrowUpFromLine aria-hidden="true" size={17} />}
                  {isSavingMovement ? "در حال ثبت…" : `ثبت ${movementType === "in" ? "ورود" : "خروج"} کالا`}
                </button>
              </div>
            </form>
          )}
        </section>
      )}

      {tab === "history" && (
        <section aria-label="گردش‌های ثبت‌شده انبار" className={styles.inventoryPanel}>
          <div className={styles.inventoryPanelHeading}>
            <div>
              <h2>گردش‌های ثبت‌شده</h2>
              <p>تاریخچه ورود، خروج و اصلاح موجودی در انبارگردانی.</p>
            </div>
            <span className={styles.inventoryCountBadge}>{formatNumber(visibleMovements.length)} گردش</span>
          </div>
          <div className="inventory-history-filters">
            <label className="advanced-filter-field">
              <span>جست‌وجوی محصول / فاکتور</span>
              <input onChange={(event) => setMovementSearch(event.target.value)} placeholder="نام کالا، شماره فاکتور یا توضیح..." value={movementSearch} />
            </label>
            <AdvancedFilters
              onChange={setFilters}
              products={products}
              show={["period", "invoiceNumber", "companyName", "supplier", "product", "manufacturer", "category", "user", "operationType"]}
              users={[...new Set(sortedMovements.map((movement) => movement.user ?? ""))].filter(Boolean)}
              values={filters}
            />
          </div>
          {visibleMovements.length === 0 ? (
            <EmptyState
              description={sortedMovements.length ? "فیلترهای انتخاب‌شده یا عبارت جست‌وجو را تغییر دهید." : "گردش‌های ثبت‌شده پس از اولین ورود یا خروج کالا در اینجا نمایش داده می‌شوند."}
              icon={sortedMovements.length ? "search" : "archive"}
              title={sortedMovements.length ? "گردشی مطابق فیلترها نیست" : "تاریخچه‌ای وجود ندارد"}
            />
          ) : (
            <div className={styles.inventoryTableWrap}>
              <table className={styles.inventoryTable}>
                <thead>
                  <tr>
                    <th scope="col">تاریخ و محصول</th>
                    <th scope="col">نوع گردش</th>
                    <th scope="col">تعداد</th>
                    <th scope="col">سری ساخت / تخصیص</th>
                    <th scope="col">توضیحات</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleMovements.map((movement) => (
                    <tr key={movement.id}>
                      <td>
                        <strong>{movement.productName}</strong>
                        <span className={styles.inventorySubtext}>
                          {formatDate(movement.createdAt.slice(0, 10))} · {new Intl.DateTimeFormat("fa-IR", { hour: "2-digit", minute: "2-digit" }).format(new Date(movement.createdAt))}
                        </span>
                      </td>
                      <td>
                        <span className={`${styles.inventoryStatus} ${movement.type === "in" ? styles.inventoryStatusOkay : movement.type === "out" ? styles.inventoryStatusOut : styles.inventoryStatusWarning}`}>
                          {movement.type === "in" ? "ورود" : movement.type === "out" ? "خروج" : "اصلاح"}
                        </span>
                      </td>
                      <td className={movement.type === "out" ? styles.inventoryTextDanger : styles.inventoryTextOkay}>
                        {movement.type === "out" ? "−" : movement.type === "in" ? "+" : "±"}{formatNumber(movement.quantity)}
                      </td>
                      <td>
                        {movement.allocations.map((allocation) => (
                          <span className={styles.inventorySubtext} key={`${movement.id}-${allocation.batchId}`}>
                            {allocation.lotNumber || "بدون شماره"} · {formatNumber(allocation.quantity)}
                          </span>
                        ))}
                      </td>
                      <td>{movement.reason || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {tab === "count" && (
        <section aria-label="انبارگردانی دستی" className={styles.inventoryPanel}>
          <div className={styles.inventoryPanelHeading}>
            <div>
              <h2>انبارگردانی دستی</h2>
              <p>مقدار شمارش‌شده هر سری ساخت را وارد و اختلاف را اعمال کنید.</p>
            </div>
            {!activeStocktake && (
              <button className={styles.inventorySecondaryButton} onClick={startStocktake} type="button">
                <Plus aria-hidden="true" size={17} />
                شروع جلسه جدید
              </button>
            )}
          </div>
          {activeStocktake ? (
            <>
              <div className={styles.inventorySessionMeta}>
                <span>جلسه آغازشده در {formatDate(activeStocktake.createdAt.slice(0, 10))}</span>
                <span>{formatNumber(activeStocktake.counts.length)} سری ساخت</span>
                <span>تغییرات به‌صورت خودکار ذخیره می‌شوند.</span>
              </div>
              {activeStocktake.counts.length === 0 ? (
                <EmptyState
                  description="این جلسه سری ساختی برای شمارش ندارد."
                  icon="archive"
                  title="موردی برای شمارش نیست"
                />
              ) : (
                <div className={styles.inventoryTableWrap}>
                  <table className={styles.inventoryTable}>
                    <thead>
                      <tr>
                        <th scope="col">محصول / سری ساخت</th>
                        <th scope="col">موجودی سامانه</th>
                        <th scope="col">موجودی شمارش‌شده</th>
                        <th scope="col">اختلاف</th>
                      </tr>
                    </thead>
                    <tbody>
                      {activeStocktake.counts.map((count) => (
                        <tr key={getBatchKey(count.productId, count.batchId)}>
                          <td>
                            <strong>{count.productName}</strong>
                            <span className={styles.inventorySubtext}>سری ساخت {count.lotNumber || "بدون شماره"}</span>
                          </td>
                          <td>{formatNumber(count.expectedQuantity)}</td>
                          <td>
                            <label className={styles.inventoryVisuallyHidden} htmlFor={`inventory-count-${count.batchId}`}>
                              موجودی شمارش‌شده برای {count.productName}، سری ساخت {count.lotNumber}
                            </label>
                            <input
                              className={styles.inventoryCountInput}
                              id={`inventory-count-${getBatchKey(count.productId, count.batchId)}`}
                              min="0"
                              onChange={(event) => updateStocktakeCount(count.productId, count.batchId, event.target.value)}
                              step="any"
                              type="number"
                              value={count.countedQuantity}
                            />
                          </td>
                          <td className={count.countedQuantity < count.expectedQuantity ? styles.inventoryTextDanger : count.countedQuantity > count.expectedQuantity ? styles.inventoryTextOkay : ""}>
                            {count.countedQuantity === count.expectedQuantity
                              ? "بدون اختلاف"
                              : `${count.countedQuantity > count.expectedQuantity ? "+" : "−"}${formatNumber(Math.abs(count.countedQuantity - count.expectedQuantity))}`}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <div className={styles.inventoryFormActions}>
                <button
                  className={styles.inventoryPrimaryButton}
                  disabled={activeStocktake.counts.length === 0}
                  onClick={completeStocktake}
                  type="button"
                >
                  <ClipboardCheck aria-hidden="true" size={17} />
                  اعمال و پایان انبارگردانی
                </button>
              </div>
            </>
          ) : stocktakes.some((session) => session.status === "completed") ? (
            <>
              <div className={styles.inventoryCompletedNotice}>
                انبارگردانی باز وجود ندارد. جلسه جدید با مقادیر فعلی موجودی ایجاد می‌شود.
              </div>
              <div className={styles.inventoryPastSessions}>
                <h3>جلسات پیشین</h3>
                {stocktakes
                  .filter((session) => session.status === "completed")
                  .slice(0, 4)
                  .map((session) => (
                    <div className={styles.inventoryPastSession} key={session.id}>
                      <span>{formatDate(session.createdAt.slice(0, 10))}</span>
                      <span>{formatNumber(session.counts.length)} سری ساخت</span>
                      <span className={`${styles.inventoryStatus} ${styles.inventoryStatusOkay}`}>پایان‌یافته</span>
                    </div>
                  ))}
              </div>
            </>
          ) : (
            <EmptyState
              description="یک جلسه بسازید تا موجودی ثبت‌شده و مقدار واقعی هر سری ساخت را مقایسه کنید."
              icon="archive"
              title="جلسه انبارگردانی فعال نیست"
            />
          )}
        </section>
      )}
    </main>
  );
}
