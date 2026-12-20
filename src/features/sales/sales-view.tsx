"use client";

import { useMemo, useState, type FormEvent } from "react";
import {
  ArrowDownLeft,
  ArrowLeft,
  CircleAlert,
  Eye,
  Pill,
  Plus,
  RotateCcw,
  ShoppingCart,
  Trash2,
  X,
} from "lucide-react";
import Link from "next/link";
import { useCurrentDay } from "../../hooks/useCurrentDay";
import { useDemoRole } from "../../hooks/useDemoRole";
import { useLocalDatabase } from "../../hooks/useLocalDatabase";
import { useProducts } from "../../hooks/useProducts";
import {
  addRecord,
  deleteRecord,
  updateRecord,
} from "../../lib/local-database";
import { readProducts, writeProducts } from "../../lib/products-storage";
import {
  readInventoryMovements,
  writeInventoryMovements,
} from "../inventory/inventory-storage";
import type { Product, ProductBatch } from "../../types/product";
import type { LocalRecord } from "../../types/local-record";
import {
  AdvancedFilters,
  emptyAdvancedFilters,
  getRecordProductText,
  isDateInAdvancedRange,
  type AdvancedFilterValues,
} from "../workspace/advanced-filters";

interface CartLine {
  productId: string;
  quantity: number;
}

interface SoldItem {
  productId: string;
  name: string;
  quantity: number;
  unitPrice: number;
  purchasePrice: number;
  taxPercent?: number;
  allocations?: {
    batchId: string;
    lotNumber: string;
    quantity: number;
    expiryDate?: string;
  }[];
}

const numberFormatter = new Intl.NumberFormat("fa-IR");
const currencyFormatter = new Intl.NumberFormat("fa-IR");

function localDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function getSellableStock(product: Product, today: number | null): number {
  return product.batches.reduce((total, batch) => {
    if (!batch.expiryDate) return total + batch.quantity;
    const expires = new Date(`${batch.expiryDate}T00:00:00`).getTime();
    return today !== null && expires >= today ? total + batch.quantity : total;
  }, 0);
}

function allocateFefo(
  product: Product,
  requested: number,
  today: number,
): ProductBatch[] {
  const sortedBatches = [...product.batches].sort((a, b) => {
    if (!a.expiryDate) return 1;
    if (!b.expiryDate) return -1;
    return a.expiryDate.localeCompare(b.expiryDate);
  });
  let remaining = requested;
  const nextBatches = sortedBatches.map((batch) => {
    const expiryTime = batch.expiryDate
      ? new Date(`${batch.expiryDate}T00:00:00`).getTime()
      : Number.POSITIVE_INFINITY;
    if (remaining <= 0 || batch.quantity <= 0 || expiryTime < today) {
      return batch;
    }
    const allocated = Math.min(batch.quantity, remaining);
    remaining -= allocated;
    return { ...batch, quantity: batch.quantity - allocated };
  });

  if (remaining > 0) {
    throw new Error(
      `${product.name}: موجودی قابل فروش برای تکمیل تعداد درخواستی کافی نیست.`,
    );
  }
  return nextBatches;
}

function formatCurrency(value: number): string {
  return `${currencyFormatter.format(value)} تومان`;
}

function nextInvoiceNumber(records: LocalRecord[]): string {
  const prefix = `SAL-${localDateKey(new Date()).replaceAll("-", "")}-`;
  const next = records.filter((record) =>
    String(record.values.invoiceNumber ?? "").startsWith(prefix),
  ).length + 1;
  return `${prefix}${String(next).padStart(3, "0")}`;
}

function parseSoldItems(invoice: LocalRecord): SoldItem[] {
  if (typeof invoice.values.itemsJson !== "string") return [];
  try {
    const parsed: unknown = JSON.parse(invoice.values.itemsJson);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SoldItem =>
        typeof item === "object" &&
        item !== null &&
        typeof item.productId === "string" &&
        typeof item.name === "string" &&
        Number.isFinite(item.quantity) &&
        Number.isFinite(item.unitPrice),
    );
  } catch {
    return [];
  }
}

export function SalesView() {
  const { products, error: productError } = useProducts();
  const { database, isLoading, error: databaseError } = useLocalDatabase();
  const today = useCurrentDay();
  const { role } = useDemoRole();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [customerName, setCustomerName] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("کارت‌خوان");
  const [discount, setDiscount] = useState(0);
  const [paid, setPaid] = useState<number | "">("");
  const [selectedProduct, setSelectedProduct] = useState("");
  const [barcode, setBarcode] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [formError, setFormError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [returningInvoice, setReturningInvoice] = useState<LocalRecord | null>(null);
  const [returnQuantities, setReturnQuantities] = useState<Record<string, string>>({});
  const [returnReason, setReturnReason] = useState("");
  const [restockReturn, setRestockReturn] = useState(true);
  const [returnError, setReturnError] = useState("");
  const [isReturning, setIsReturning] = useState(false);
  const [filters, setFilters] =
    useState<AdvancedFilterValues>(emptyAdvancedFilters);

  const activeProducts = products.filter(
    (product) =>
      product.isActive && getSellableStock(product, today) > 0,
  );
  const saleInvoices = database.invoices
    .filter((record) => record.values.type === "فروش")
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const filteredSaleInvoices = saleInvoices.filter((invoice) => {
    const itemsText = getRecordProductText(invoice);
    const matchingProducts = products.filter((product) =>
      (!filters.product || filters.product === "all" || product.name === filters.product) &&
      (!filters.supplier || filters.supplier === "all" || product.supplier === filters.supplier) &&
      (!filters.manufacturer || filters.manufacturer === "all" || product.manufacturer === filters.manufacturer) &&
      (!filters.category || filters.category === "all" || product.category === filters.category) &&
      (!filters.productType || filters.productType === "all" || product.dosageForm === filters.productType),
    );
    const productFiltersActive = filters.product !== "all" ||
      filters.supplier !== "all" ||
      filters.manufacturer !== "all" ||
      filters.category !== "all" ||
      filters.productType !== "all";
    return (
      isDateInAdvancedRange(invoice.values.date, filters) &&
      (!filters.invoiceNumber ||
        [invoice.values.invoiceNumber, invoice.values.referenceNumber]
          .some((value) => String(value ?? "").toLocaleLowerCase().includes(filters.invoiceNumber.toLocaleLowerCase()))) &&
      (!filters.companyName ||
        [invoice.values.customerName, invoice.values.partyName, invoice.values.supplierName]
          .some((value) => String(value ?? "").toLocaleLowerCase().includes(filters.companyName.trim().toLocaleLowerCase()))) &&
      (filters.party === "all" || String(invoice.values.customerName ?? invoice.values.partyName ?? "") === filters.party) &&
      (filters.paymentMethod === "all" || invoice.values.paymentMethod === filters.paymentMethod) &&
      (filters.invoiceStatus === "all" || invoice.values.status === filters.invoiceStatus) &&
      (filters.user === "all" || invoice.values.user === filters.user) &&
      (!productFiltersActive || (matchingProducts.length > 0 && matchingProducts.some((product) =>
        itemsText.includes(product.id.toLocaleLowerCase()) ||
        itemsText.includes(product.name.toLocaleLowerCase()),
      )))
    );
  });
  const customerOptions = [...new Set(database.customers.map((customer) => String(customer.values.name ?? "")))].filter(Boolean);
  const userOptions = [...new Set(database.users.map((user) => String(user.values.name ?? "")))].filter(Boolean);
  const salesReturns = database.invoices.filter(
    (record) => record.values.type === "مرجوعی فروش",
  );
  const netSalesTotal =
    saleInvoices.reduce(
      (sum, item) => sum + Number(item.values.total || 0),
      0,
    ) -
    salesReturns.reduce((sum, item) => sum + Number(item.values.total || 0), 0);
  const salesBalance = Math.max(
    0,
    saleInvoices.reduce(
      (sum, item) =>
        sum +
        Math.max(
          0,
          Number(item.values.total || 0) -
            Number(item.values.paid || 0) -
            Number(item.values.returnedAmount || 0),
        ),
      0,
    ),
  );

  const lineItems = useMemo(
    () =>
      cart.flatMap((line) => {
        const product = products.find((item) => item.id === line.productId);
        return product ? [{ product, quantity: line.quantity }] : [];
      }),
    [cart, products],
  );
  const subtotal = lineItems.reduce(
    (sum, line) => sum + line.product.salePrice * line.quantity,
    0,
  );
  const tax = lineItems.reduce(
    (sum, line) =>
      sum +
      Math.round(
        line.product.salePrice *
          line.quantity *
          (line.product.taxPercent / 100),
      ),
    0,
  );
  const total = Math.max(0, subtotal + tax - discount);

  function addToCart(productId = selectedProduct) {
    setFormError("");
    const product = products.find((item) => item.id === productId);
    if (!product) {
      setFormError("یک محصول انتخاب کنید.");
      return;
    }
    const existingQuantity =
      cart.find((line) => line.productId === product.id)?.quantity ?? 0;
    if (
      quantity < 1 ||
      existingQuantity + quantity > getSellableStock(product, today)
    ) {
      setFormError(
        `موجودی قابل فروش «${product.name}» ${numberFormatter.format(
          getSellableStock(product, today),
        )} ${product.unit} است.`,
      );
      return;
    }
    setCart((current) => {
      const exists = current.some((line) => line.productId === product.id);
      return exists
        ? current.map((line) =>
            line.productId === product.id
              ? { ...line, quantity: line.quantity + quantity }
              : line,
          )
        : [...current, { productId: product.id, quantity }];
    });
    setSelectedProduct("");
    setQuantity(1);
  }

  function submitSale(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");
    setSuccessMessage("");
    if (lineItems.length === 0) {
      setFormError("سبد فروش خالی است؛ ابتدا محصول اضافه کنید.");
      return;
    }
    if (discount > subtotal + tax) {
      setFormError("تخفیف نمی‌تواند از مبلغ فاکتور بیشتر باشد.");
      return;
    }

    const paidAmount = paid === "" ? total : paid;
    if (paidAmount < 0 || paidAmount > total) {
      setFormError("مبلغ پرداخت‌شده باید بین صفر و مبلغ کل باشد.");
      return;
    }
    const paymentStatus =
      paidAmount === total
        ? "پرداخت‌شده"
        : paidAmount === 0
          ? "پرداخت‌نشده"
          : "پرداخت ناقص";

    let updatedProducts: Product[];
    let invoice: LocalRecord | undefined;
    try {
      if (today === null) {
        throw new Error("تاریخ دستگاه برای ثبت فروش هنوز آماده نیست.");
      }
      const currentProducts = readProducts();
      const currentItems = lineItems.map((line) => {
        const currentProduct = currentProducts.find(
          (product) => product.id === line.product.id,
        );
        if (!currentProduct) {
          throw new Error(`محصول «${line.product.name}» دیگر در فهرست نیست.`);
        }
        const batches = allocateFefo(currentProduct, line.quantity, today);
        const allocations = currentProduct.batches.flatMap((batch) => {
          const updatedBatch = batches.find((item) => item.id === batch.id);
          const allocated = batch.quantity - (updatedBatch?.quantity ?? 0);
          return allocated > 0
            ? [
                {
                  batchId: batch.id,
                  lotNumber: batch.lotNumber,
                  quantity: allocated,
                  expiryDate: batch.expiryDate,
                },
              ]
            : [];
        });
        return {
          ...line,
          product: currentProduct,
          batches,
          allocations,
        };
      });
      const allocations = new Map(
        currentItems.map((line) => [line.product.id, line.batches]),
      );
      updatedProducts = currentProducts.map((product) => {
        const batches = allocations.get(product.id);
        return batches ? { ...product, batches, updatedAt: new Date().toISOString() } : product;
      });

      const invoiceNumber = nextInvoiceNumber(database.invoices);
      const beforeProducts = currentProducts;
      const beforeMovements = readInventoryMovements();
      let productsWritten = false;
      let movementsWritten = false;
      invoice = addRecord("invoices", {
        type: "فروش",
        invoiceNumber,
        date: localDateKey(new Date()),
        customerName: customerName.trim(),
        paymentMethod,
        itemsSummary: lineItems
          .map(
            ({ product, quantity: itemQuantity }) =>
              `${product.name} × ${numberFormatter.format(itemQuantity)}`,
          )
          .join("، "),
        itemsJson: JSON.stringify(
          currentItems.map(({ product, quantity: itemQuantity, allocations }) => ({
            productId: product.id,
            name: product.name,
            quantity: itemQuantity,
            unitPrice: product.salePrice,
            purchasePrice: product.purchasePrice,
            taxPercent: product.taxPercent,
            allocations,
          })),
        ),
        subtotal,
        discount,
        tax,
        total,
        paid: paidAmount,
        status: paymentStatus,
        user: role === "admin" ? "مدیر سیستم" : "کارمند داروخانه",
      });
      try {
        writeProducts(updatedProducts);
        productsWritten = true;
        writeInventoryMovements([
          ...beforeMovements,
          ...currentItems.map(({ product, quantity: itemQuantity, allocations }) => ({
            id: crypto.randomUUID(),
            productId: product.id,
            productName: product.name,
            type: "out" as const,
            quantity: itemQuantity,
            createdAt: new Date().toISOString(),
            reason: `فروش فاکتور ${invoiceNumber}`,
            allocations,
            invoiceNumber,
            partyName: customerName.trim(),
            user: role === "admin" ? "مدیر سیستم" : "کارمند داروخانه",
          })),
        ]);
        movementsWritten = true;
      } catch (error) {
        const rollbackErrors: string[] = [];
        if (productsWritten) {
          try {
            writeProducts(beforeProducts);
          } catch {
            rollbackErrors.push("بازگردانی موجودی");
          }
        }
        if (movementsWritten) {
          try {
            writeInventoryMovements(beforeMovements);
          } catch {
            rollbackErrors.push("بازگردانی گردش انبار");
          }
        }
        try {
          deleteRecord("invoices", invoice.id);
          invoice = undefined;
        } catch {
          rollbackErrors.push("حذف فاکتور فروش");
        }
        throw new Error(
          rollbackErrors.length
            ? `${error instanceof Error ? error.message : "ثبت فروش ناموفق بود."} همچنین ${rollbackErrors.join("، ")} ناموفق بود؛ داده‌ها را بررسی کنید.`
            : error instanceof Error
              ? error.message
              : "ثبت فروش ناموفق بود.",
        );
      }
    } catch (error) {
      if (invoice) {
        try {
          deleteRecord("invoices", invoice.id);
        } catch {
          setFormError(
            "ثبت فروش کامل نشد و بازگردانی فاکتور هم با خطا روبه‌رو شد؛ فاکتور و موجودی را بررسی کنید.",
          );
          return;
        }
      }
      setFormError(
        error instanceof Error
          ? error.message
          : "ثبت فروش با خطای غیرمنتظره روبه‌رو شد.",
      );
      return;
    }

    setCart([]);
    setCustomerName("");
    setDiscount(0);
    setPaid("");
    setDialogOpen(false);
    setSuccessMessage(`فاکتور ${String(invoice.values.invoiceNumber)} ثبت شد.`);
  }

  function openSalesReturn(invoice: LocalRecord) {
    setReturnError("");
    setReturnReason("");
    setRestockReturn(true);
    setReturningInvoice(invoice);
    setReturnQuantities(
      Object.fromEntries(
        parseSoldItems(invoice).map((item) => [item.productId, "0"]),
      ),
    );
  }

  function submitSalesReturn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!returningInvoice) return;
    setReturnError("");
    if (!returnReason.trim()) {
      setReturnError("علت مرجوعی را وارد کنید.");
      return;
    }
    if (today === null) {
      setReturnError("تاریخ دستگاه برای ثبت مرجوعی آماده نیست.");
      return;
    }

    const soldItems = parseSoldItems(returningInvoice);
    if (soldItems.length === 0) {
      setReturnError("اقلام این فاکتور قابل خواندن نیست؛ مرجوعی ممکن نیست.");
      return;
    }
    const priorReturns = database.invoices.filter(
      (invoice) =>
        invoice.values.type === "مرجوعی فروش" &&
        invoice.values.sourceInvoiceId === returningInvoice.id,
    );
    const selected = soldItems
      .map((item) => {
        const alreadyReturned = priorReturns.reduce((sum, invoice) => {
          if (typeof invoice.values.itemsJson !== "string") return sum;
          try {
            const returned: unknown = JSON.parse(invoice.values.itemsJson);
            if (!Array.isArray(returned)) return sum;
            const line = returned.find(
              (candidate) =>
                typeof candidate === "object" &&
                candidate !== null &&
                "productId" in candidate &&
                candidate.productId === item.productId,
            );
            return sum + (line && "quantity" in line ? Number(line.quantity) || 0 : 0);
          } catch {
            return sum;
          }
        }, 0);
        return {
          item,
          alreadyReturned,
          quantity: Number(returnQuantities[item.productId] || 0),
        };
      })
      .filter((entry) => entry.quantity > 0);
    if (selected.length === 0) {
      setReturnError("تعداد مرجوعی حداقل یک قلم باید بیشتر از صفر باشد.");
      return;
    }
    const exceedsSold = selected.find(
      ({ item, alreadyReturned, quantity: requested }) =>
        !Number.isInteger(requested) ||
        requested > item.quantity - alreadyReturned,
    );
    if (exceedsSold) {
      setReturnError(`تعداد مرجوعی «${exceedsSold.item.name}» از تعداد قابل مرجوعی بیشتر است.`);
      return;
    }

    const originalGross = soldItems.reduce(
      (sum, item) =>
        sum +
        item.quantity *
          item.unitPrice *
          (1 + (Number(item.taxPercent) || 0) / 100),
      0,
    );
    const returnedGross = selected.reduce(
      (sum, entry) =>
        sum +
        entry.quantity *
          entry.item.unitPrice *
          (1 + (Number(entry.item.taxPercent) || 0) / 100),
      0,
    );
    const discountShare =
      originalGross > 0
        ? (Number(returningInvoice.values.discount) || 0) *
          (returnedGross / originalGross)
        : 0;
    const returnTotal = Math.max(0, Math.round(returnedGross - discountShare));
    const previouslyReturnedAmount = priorReturns.reduce(
      (sum, invoice) => sum + Number(invoice.values.total || 0),
      0,
    );
    const total = Number(returningInvoice.values.total) || 0;
    const paidAmount = Number(returningInvoice.values.paid) || 0;
    const remainingDue = Math.max(
      0,
      total - paidAmount - previouslyReturnedAmount,
    );
    const refundAmount = Math.max(
      0,
      returnTotal - Math.min(returnTotal, remainingDue),
    );
    const previouslyRefunded = priorReturns.reduce(
      (sum, invoice) => sum + Number(invoice.values.paid || 0),
      0,
    );
    if (refundAmount > paidAmount - previouslyRefunded) {
      setReturnError("مبلغ پرداخت‌شده برای بازپرداخت این مرجوعی کافی نیست.");
      return;
    }

    setIsReturning(true);
    let beforeProducts: Product[] = [];
    let beforeMovements: ReturnType<typeof readInventoryMovements> = [];
    let productsWritten = false;
    let movementsWritten = false;
    let returnedInvoice: LocalRecord | undefined;
    let financeRecord: LocalRecord | undefined;
    let originalInvoiceUpdated = false;
    const oldInvoiceValues = returningInvoice.values;
    try {
      beforeProducts = readProducts();
      beforeMovements = readInventoryMovements();
      const updatedProducts = [...beforeProducts];
      const restoredItems = selected.map(({ item, quantity: requested }) => {
        const allocations: NonNullable<SoldItem["allocations"]> = [];
        const productIndex = restockReturn
          ? updatedProducts.findIndex(
            (product) => product.id === item.productId,
            )
          : -1;
        if (restockReturn && productIndex < 0) {
            throw new Error(`محصول «${item.name}» دیگر در فهرست نیست.`);
        }
        const soldAllocations = item.allocations ?? [];
        if (restockReturn && soldAllocations.length === 0) {
            throw new Error(
              `سری ساخت فروش «${item.name}» در فاکتور ذخیره نشده است؛ انبارگردانی دستی لازم است.`,
            );
        }
        const previousByBatch = new Map<string, number>();
        priorReturns.forEach((invoice) => {
          if (typeof invoice.values.itemsJson !== "string") return;
          try {
            const returned: unknown = JSON.parse(invoice.values.itemsJson);
            if (!Array.isArray(returned)) return;
            const returnedLines: unknown[] = returned;
            returnedLines.forEach((line) => {
              if (
                typeof line === "object" &&
                line !== null &&
                "productId" in line &&
                line.productId === item.productId &&
                "allocations" in line &&
                Array.isArray(line.allocations)
              ) {
                const rawAllocations: unknown[] = line.allocations;
                rawAllocations.forEach((allocation) => {
                  if (
                    typeof allocation === "object" &&
                    allocation !== null &&
                    "batchId" in allocation &&
                    "quantity" in allocation
                  ) {
                    const batchId = String(allocation.batchId);
                    previousByBatch.set(
                      batchId,
                      (previousByBatch.get(batchId) ?? 0) +
                        Number(allocation.quantity || 0),
                    );
                  }
                });
              }
            });
          } catch {
            throw new Error("اطلاعات بچ مرجوعی قبلی قابل خواندن نیست.");
          }
        });
        let remaining = requested;
        const sorted = [...soldAllocations].sort((a, b) => {
          if (!a.expiryDate) return 1;
          if (!b.expiryDate) return -1;
          return a.expiryDate.localeCompare(b.expiryDate);
        });
        const product =
          productIndex >= 0 ? updatedProducts[productIndex] : undefined;
        for (const soldBatch of sorted) {
          if (remaining <= 0) break;
          if (
            restockReturn &&
            soldBatch.expiryDate &&
            soldBatch.expiryDate < localDateKey(new Date(today))
          ) {
            continue;
          }
          if (
            restockReturn &&
            !product?.batches.some((batch) => batch.id === soldBatch.batchId)
          ) {
            continue;
          }
          const available =
            soldBatch.quantity -
            (previousByBatch.get(soldBatch.batchId) ?? 0);
          const restored = Math.min(available, remaining);
          if (restored <= 0) continue;
          allocations.push({
            batchId: soldBatch.batchId,
            lotNumber: soldBatch.lotNumber,
            quantity: restored,
            expiryDate: soldBatch.expiryDate,
          });
          remaining -= restored;
        }
        if (restockReturn && remaining > 0) {
          throw new Error(
            `از سری ساخت‌های سالم فاکتور، تعداد کافی برای بازگشت «${item.name}» وجود ندارد.`,
          );
        }
        if (restockReturn && product && productIndex >= 0) {
          updatedProducts[productIndex] = {
            ...product,
            batches: product.batches.map((batch) => {
              const allocation = allocations.find(
                (entry) => entry.batchId === batch.id,
              );
              return allocation
                ? { ...batch, quantity: batch.quantity + allocation.quantity }
                : batch;
            }),
            updatedAt: new Date().toISOString(),
          };
        }
        return {
          productId: item.productId,
          name: item.name,
          quantity: requested,
          unitPrice: item.unitPrice,
          purchasePrice: item.purchasePrice,
          taxPercent: Number(item.taxPercent) || 0,
          restocked: restockReturn,
          allocations,
        };
      });

      const returnNumber = `RET-${localDateKey(new Date()).replaceAll("-", "")}-${String(database.invoices.length + 1).padStart(3, "0")}`;
      const timestamp = new Date().toISOString();
      if (restockReturn) {
        writeProducts(updatedProducts);
        productsWritten = true;
        writeInventoryMovements([
          ...beforeMovements,
          ...restoredItems
            .filter((item) => item.allocations.length > 0)
            .map((item) => ({
              id: crypto.randomUUID(),
              productId: item.productId,
              productName: item.name,
              type: "in" as const,
              quantity: item.quantity,
              createdAt: timestamp,
              reason: `مرجوعی فروش فاکتور ${String(returningInvoice.values.invoiceNumber ?? "")}`,
              allocations: item.allocations.map(
                ({ batchId, lotNumber, quantity }) => ({
                  batchId,
                  lotNumber,
                  quantity,
                }),
              ),
              invoiceNumber: returnNumber,
              partyName: String(returningInvoice.values.customerName ?? returningInvoice.values.partyName ?? ""),
              user: role === "admin" ? "مدیر سیستم" : "کارمند داروخانه",
            })),
        ]);
        movementsWritten = true;
      }

      returnedInvoice = addRecord("invoices", {
        type: "مرجوعی فروش",
        invoiceNumber: returnNumber,
        referenceNumber: String(returningInvoice.values.invoiceNumber ?? ""),
        sourceInvoiceId: returningInvoice.id,
        date: localDateKey(new Date()),
        customerName: String(returningInvoice.values.customerName ?? ""),
        partyName: String(returningInvoice.values.customerName ?? ""),
        itemsSummary: restoredItems
          .map(({ name, quantity }) => `${name} × ${numberFormatter.format(quantity)}`)
          .join("، "),
        itemsJson: JSON.stringify(restoredItems),
        total: returnTotal,
        paid: refundAmount,
        creditApplied: returnTotal - refundAmount,
        status:
          refundAmount === returnTotal ? "بازپرداخت‌شده" : "از مانده کسر شد",
        notes: returnReason.trim(),
      });
      updateRecord("invoices", returningInvoice.id, {
        ...returningInvoice.values,
        returnedAmount: previouslyReturnedAmount + returnTotal,
        refundedAmount: previouslyRefunded + refundAmount,
      });
      originalInvoiceUpdated = true;
      if (refundAmount > 0) {
        financeRecord = addRecord("finance", {
          type: "پرداخت",
          title: `بازپرداخت مرجوعی ${returnNumber}`,
          category: "فروش",
          amount: refundAmount,
          date: localDateKey(new Date()),
          partyName: String(returningInvoice.values.customerName ?? ""),
          method: "نقدی",
          reference: returnNumber,
          invoiceId: returningInvoice.id,
        });
      }
      setReturningInvoice(null);
      setSuccessMessage(`مرجوعی ${returnNumber} ثبت شد.`);
    } catch (error) {
      const rollbackErrors: string[] = [];
      if (financeRecord) {
        try {
          deleteRecord("finance", financeRecord.id);
        } catch {
          rollbackErrors.push("حذف تراکنش بازپرداخت");
        }
      }
      if (originalInvoiceUpdated) {
        try {
          updateRecord("invoices", returningInvoice.id, oldInvoiceValues);
        } catch {
          rollbackErrors.push("بازگردانی فاکتور اصلی");
        }
      }
      if (returnedInvoice) {
        try {
          deleteRecord("invoices", returnedInvoice.id);
        } catch {
          rollbackErrors.push("حذف سند مرجوعی");
        }
      }
      if (productsWritten) {
        try {
          writeProducts(beforeProducts);
        } catch {
          rollbackErrors.push("بازگردانی موجودی");
        }
      }
      if (movementsWritten) {
        try {
          writeInventoryMovements(beforeMovements);
        } catch {
          rollbackErrors.push("بازگردانی گردش انبار");
        }
      }
      setReturnError(
        rollbackErrors.length
          ? `${error instanceof Error ? error.message : "ثبت مرجوعی ناموفق بود."} همچنین ${rollbackErrors.join("، ")} ناموفق بود؛ داده‌ها را بررسی کنید.`
          : error instanceof Error
            ? error.message
            : "ثبت مرجوعی با خطای غیرمنتظره روبه‌رو شد.",
      );
    } finally {
      setIsReturning(false);
    }
  }

  return (
    <div className="page-stack">
      <div className="page-heading">
        <div>
          <div className="breadcrumbs">
            <Link href="/dashboard">مدیریت</Link>
            <span>/</span>
            <strong>فروش</strong>
          </div>
          <h1>فروش</h1>
          <p>ثبت فاکتور فروش با کنترل موجودی و خروج سری ساخت بر اساس FEFO.</p>
        </div>
        <button
          className="primary-button"
          onClick={() => {
            setSuccessMessage("");
            setFormError("");
            setDialogOpen(true);
          }}
          type="button"
        >
          <Plus size={16} />
          ثبت فروش جدید
        </button>
      </div>

      {successMessage && (
        <div className="success-banner" role="status">
          <ArrowDownLeft size={17} />
          {successMessage}
        </div>
      )}
      {(productError || databaseError) && (
        <div className="storage-error" role="alert">
          <CircleAlert size={17} />
          {productError || databaseError}
        </div>
      )}

      <section className="summary-grid">
        <article className="summary-card">
          <span className="summary-icon summary-icon-green"><ShoppingCart size={18} /></span>
          <span className="summary-label">فاکتورهای فروش</span>
          <strong>{numberFormatter.format(saleInvoices.length)}</strong>
          <small>ذخیره‌شده در این مرورگر</small>
        </article>
        <article className="summary-card">
          <span className="summary-icon summary-icon-blue"><ArrowDownLeft size={18} /></span>
          <span className="summary-label">مجموع فروش ثبت‌شده</span>
          <strong className="summary-currency">
            {formatCurrency(netSalesTotal)}
          </strong>
          <small>بر اساس فاکتورهای فروش</small>
        </article>
        <article className="summary-card">
          <span className="summary-icon summary-icon-violet"><Pill size={18} /></span>
          <span className="summary-label">محصولات قابل فروش</span>
          <strong>{numberFormatter.format(activeProducts.length)}</strong>
          <small>با موجودی غیرمنقضی</small>
        </article>
        <article className="summary-card">
          <span className="summary-icon summary-icon-amber"><CircleAlert size={18} /></span>
          <span className="summary-label">مانده فاکتورها</span>
          <strong className="summary-currency">
            {formatCurrency(salesBalance)}
          </strong>
          <small>فروش اعتباری / پرداخت ناقص</small>
        </article>
      </section>

      <section className="content-card data-card">
        <div className="table-toolbar">
          <div className="table-title">
            <h2>فاکتورهای فروش</h2>
            <span>{numberFormatter.format(filteredSaleInvoices.length)} از {numberFormatter.format(saleInvoices.length)} مورد</span>
          </div>
        </div>
        <AdvancedFilters
          onChange={setFilters}
          parties={customerOptions}
          products={products}
          show={["period", "invoiceNumber", "companyName", "party", "supplier", "product", "manufacturer", "category", "productType", "user", "paymentMethod", "invoiceStatus"]}
          users={userOptions}
          values={filters}
        />
        <div className="table-scroll">
          <table className="workspace-table">
            <thead>
              <tr>
                <th>شماره فاکتور</th>
                <th>تاریخ</th>
                <th>مشتری</th>
                <th>اقلام</th>
                <th>مبلغ کل</th>
                <th>پرداخت‌شده</th>
                <th>روش پرداخت</th>
                <th>وضعیت</th>
                <th>عملیات</th>
              </tr>
            </thead>
            <tbody>
              {filteredSaleInvoices.slice(0, 50).map((invoice) => (
                <tr key={invoice.id}>
                  <td dir="ltr">{String(invoice.values.invoiceNumber ?? "—")}</td>
                  <td>{String(invoice.values.date ?? "—")}</td>
                  <td>{String(invoice.values.customerName ?? "مشتری گذری") || "مشتری گذری"}</td>
                  <td>{String(invoice.values.itemsSummary ?? "—")}</td>
                  <td>{formatCurrency(Number(invoice.values.total || 0))}</td>
                  <td>{formatCurrency(Number(invoice.values.paid || 0))}</td>
                  <td>{String(invoice.values.paymentMethod ?? "—")}</td>
                  <td><span className="status-pill status-available">{String(invoice.values.status ?? "—")}</span></td>
                  <td>
                    <div className="row-actions">
                      <Link
                        aria-label={`مشاهده فاکتور ${String(invoice.values.invoiceNumber ?? "")}`}
                        className="row-action-button"
                        href={`/invoices?detail=${encodeURIComponent(invoice.id)}`}
                        title="جزئیات فاکتور"
                      >
                        <Eye size={15} />
                      </Link>
                      <button
                        aria-label={`ثبت مرجوعی فاکتور ${String(invoice.values.invoiceNumber ?? "")}`}
                        className="row-action-button"
                        onClick={() => openSalesReturn(invoice)}
                        title="ثبت مرجوعی"
                        type="button"
                      >
                        <RotateCcw size={15} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!isLoading && filteredSaleInvoices.length === 0 && (
            <div className="module-empty-state">
              <span><ShoppingCart size={22} /></span>
              <strong>{saleInvoices.length ? "فاکتوری با این فیلترها پیدا نشد" : "هنوز فاکتور فروشی ثبت نشده است"}</strong>
              <small>{saleInvoices.length ? "فیلترهای تاریخ، مشتری، کالا یا وضعیت پرداخت را تغییر دهید." : "با ثبت فروش، موجودی سری ساخت‌ها بر اساس اولویت انقضا کم می‌شود."}</small>
            </div>
          )}
        </div>
      </section>

      {dialogOpen && (
        <div className="dialog-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setDialogOpen(false);
        }}>
          <section aria-labelledby="sale-dialog-title" aria-modal="true" className="product-dialog sale-dialog" role="dialog">
            <header className="dialog-header">
              <div>
                <h2 id="sale-dialog-title">ثبت فروش جدید</h2>
                <p>پس از ثبت فاکتور، کالا از سری ساخت‌هایی با تاریخ انقضای نزدیک‌تر خارج می‌شود.</p>
              </div>
              <button aria-label="بستن پنجره" className="icon-button" onClick={() => setDialogOpen(false)} type="button"><X size={18} /></button>
            </header>
            <form className="sale-form" onSubmit={submitSale}>
              <div className="sale-add-line">
                <label className="form-field">
                  <span>اسکن یا ورود بارکد</span>
                  <input
                    autoComplete="off"
                    inputMode="numeric"
                    onChange={(event) => {
                      const value = event.target.value.trim();
                      setBarcode(value);
                      const matched = activeProducts.find((product) =>
                        product.barcode === value,
                      );
                      if (matched) {
                        setSelectedProduct(matched.id);
                        setFormError("");
                      }
                    }}
                    onKeyDown={(event) => {
                      if (event.key !== "Enter") return;
                      event.preventDefault();
                      const matched = activeProducts.find((product) =>
                        product.barcode === barcode,
                      );
                      if (matched) {
                        setSelectedProduct(matched.id);
                        addToCart(matched.id);
                      } else {
                        setFormError("محصولی با این بارکد در موجودی فروش پیدا نشد.");
                      }
                    }}
                    placeholder="بارکد کالا"
                    value={barcode}
                  />
                </label>
                <label className="form-field">
                  <span>انتخاب محصول</span>
                  <select onChange={(event) => setSelectedProduct(event.target.value)} required value={selectedProduct}>
                    <option value="">انتخاب محصول از موجودی</option>
                    {activeProducts.map((product) => (
                      <option key={product.id} value={product.id}>
                        {product.name} — موجودی قابل فروش {numberFormatter.format(getSellableStock(product, today))}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="form-field">
                  <span>تعداد</span>
                  <input min="1" onChange={(event) => setQuantity(Number(event.target.value))} required type="number" value={quantity} />
                </label>
                <button className="secondary-button sale-add-button" onClick={() => addToCart()} type="button"><Plus size={15} />افزودن</button>
              </div>

              {lineItems.length > 0 ? (
                <div className="sale-cart">
                  {lineItems.map(({ product, quantity: itemQuantity }) => (
                    <div className="sale-cart-row" key={product.id}>
                      <span className="sale-cart-icon"><Pill size={16} /></span>
                      <span className="sale-cart-name"><strong>{product.name}</strong><small>{formatCurrency(product.salePrice)} × {numberFormatter.format(itemQuantity)}</small></span>
                      <strong>{formatCurrency(product.salePrice * itemQuantity)}</strong>
                      <button aria-label={`حذف ${product.name} از سبد`} className="row-action-button is-danger" onClick={() => setCart((current) => current.filter((line) => line.productId !== product.id))} type="button"><Trash2 size={15} /></button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="sale-cart-empty">سبد فروش خالی است.</div>
              )}

              <div className="form-grid sale-meta-grid">
                <label className="form-field"><span>نام مشتری (اختیاری)</span><input onChange={(event) => setCustomerName(event.target.value)} value={customerName} /></label>
                <label className="form-field"><span>روش پرداخت</span><select onChange={(event) => setPaymentMethod(event.target.value)} value={paymentMethod}><option>نقدی</option><option>کارت‌خوان</option><option>انتقال بانکی</option><option>ترکیبی</option><option>اعتباری</option></select></label>
                <label className="form-field"><span>تخفیف (تومان)</span><input min="0" onChange={(event) => setDiscount(Number(event.target.value))} type="number" value={discount} /></label>
                <label className="form-field"><span>مبلغ پرداخت‌شده (خالی = کامل)</span><input min="0" onChange={(event) => setPaid(event.target.value === "" ? "" : Number(event.target.value))} type="number" value={paid} /></label>
              </div>

              <div className="sale-total">
                <span>جمع کالاها <strong>{formatCurrency(subtotal)}</strong></span>
                <span>مالیات <strong>{formatCurrency(tax)}</strong></span>
                <span>تخفیف <strong>{formatCurrency(discount)}</strong></span>
                <span className="sale-grand-total">مبلغ نهایی <strong>{formatCurrency(total)}</strong></span>
              </div>

              {formError && <p className="form-error" role="alert">{formError}</p>}
              <footer className="dialog-footer">
                <button className="secondary-button" onClick={() => setDialogOpen(false)} type="button">انصراف</button>
                <button className="primary-button" disabled={lineItems.length === 0} type="submit">ثبت فاکتور <ArrowLeft size={15} /></button>
              </footer>
            </form>
          </section>
        </div>
      )}

      {returningInvoice && (
        <div className="dialog-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget && !isReturning) setReturningInvoice(null);
        }}>
          <section aria-labelledby="sale-return-title" aria-modal="true" className="product-dialog sale-dialog" role="dialog">
            <header className="dialog-header">
              <div>
                <h2 id="sale-return-title">مرجوعی فاکتور {String(returningInvoice.values.invoiceNumber ?? "")}</h2>
                <p>تعداد مرجوعی از اقلام فروخته‌شده کسر می‌شود؛ بازپرداخت و مانده به‌صورت خودکار محاسبه خواهد شد.</p>
              </div>
              <button aria-label="بستن پنجره" className="icon-button" disabled={isReturning} onClick={() => setReturningInvoice(null)} type="button"><X size={18} /></button>
            </header>
            <form className="sale-form" onSubmit={submitSalesReturn}>
              <div className="sale-return-lines">
                {parseSoldItems(returningInvoice).map((item) => {
                  const previouslyReturned = database.invoices.reduce((sum, invoice) => {
                    if (
                      invoice.values.type !== "مرجوعی فروش" ||
                      invoice.values.sourceInvoiceId !== returningInvoice.id ||
                      typeof invoice.values.itemsJson !== "string"
                    ) return sum;
                    try {
                      const returned: unknown = JSON.parse(invoice.values.itemsJson);
                      if (!Array.isArray(returned)) return sum;
                      const line = returned.find(
                        (candidate) =>
                          typeof candidate === "object" &&
                          candidate !== null &&
                          "productId" in candidate &&
                          candidate.productId === item.productId,
                      );
                      return sum + (line && "quantity" in line ? Number(line.quantity) || 0 : 0);
                    } catch {
                      return sum;
                    }
                  }, 0);
                  const available = Math.max(0, item.quantity - previouslyReturned);
                  return (
                    <label className="sale-return-line" key={item.productId}>
                      <span>
                        <strong>{item.name}</strong>
                        <small>فروخته‌شده: {numberFormatter.format(item.quantity)} · قبلاً مرجوع‌شده: {numberFormatter.format(previouslyReturned)} · مانده: {numberFormatter.format(available)}</small>
                      </span>
                      <input aria-label={`تعداد مرجوعی ${item.name}`} max={available} min="0" onChange={(event) => setReturnQuantities((current) => ({ ...current, [item.productId]: event.target.value }))} type="number" value={returnQuantities[item.productId] ?? "0"} />
                    </label>
                  );
                })}
              </div>
              <label className="form-field"><span>علت مرجوعی</span><textarea onChange={(event) => setReturnReason(event.target.value)} required rows={2} value={returnReason} /></label>
              <label className="sale-restock-option">
                <input checked={restockReturn} onChange={(event) => setRestockReturn(event.target.checked)} type="checkbox" />
                <span>بازگشت به موجودی قابل فروش (فقط سری ساخت اصلی و منقضی‌نشده)</span>
              </label>
              {returnError && <p className="form-error" role="alert">{returnError}</p>}
              <footer className="dialog-footer">
                <button className="secondary-button" disabled={isReturning} onClick={() => setReturningInvoice(null)} type="button">انصراف</button>
                <button className="primary-button" disabled={isReturning} type="submit">{isReturning ? "در حال ثبت..." : "ثبت مرجوعی"} <RotateCcw size={15} /></button>
              </footer>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
