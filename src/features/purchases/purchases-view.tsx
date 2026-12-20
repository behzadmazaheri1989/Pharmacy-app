"use client";

import { useMemo, useState, type FormEvent } from "react";
import {
  ArrowDownToLine,
  ArrowLeft,
  CircleAlert,
  Download,
  PackageCheck,
  Plus,
  ShoppingBag,
  Truck,
  X,
} from "lucide-react";
import Link from "next/link";
import { useCurrentDay } from "../../hooks/useCurrentDay";
import { useDemoRole } from "../../hooks/useDemoRole";
import { useLocalDatabase } from "../../hooks/useLocalDatabase";
import { useProducts } from "../../hooks/useProducts";
import { addRecord, deleteRecord } from "../../lib/local-database";
import { readProducts, writeProducts } from "../../lib/products-storage";
import {
  readInventoryMovements,
  writeInventoryMovements,
  type InventoryMovement,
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

interface OrderItem {
  productId: string;
  name: string;
  quantity: number;
  unitPrice: number;
  received: number;
}
interface ReceiveLine {
  quantity: string;
  lotNumber: string;
  expiryDate: string;
  productionDate: string;
  location: string;
  unitPrice: string;
}

const numberFormatter = new Intl.NumberFormat("fa-IR");
const currencyFormatter = new Intl.NumberFormat("fa-IR");
const orderStatuses = ["پیش‌نویس", "منتظر تأیید", "تأییدشده", "در حال ارسال"];

function localDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function formatCurrency(value: number): string {
  return `${currencyFormatter.format(value)} تومان`;
}

function parseItems(order: LocalRecord): OrderItem[] {
  const raw = order.values.itemsJson;
  if (typeof raw !== "string") return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is OrderItem =>
        typeof item === "object" &&
        item !== null &&
        typeof item.productId === "string" &&
        typeof item.name === "string" &&
        Number.isFinite(item.quantity) &&
        Number.isFinite(item.unitPrice) &&
        Number.isFinite(item.received),
    );
  } catch {
    return [];
  }
}

function makeId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;
}

function nextInvoiceNumber(invoices: LocalRecord[]): string {
  const date = localDateKey(new Date()).replaceAll("-", "");
  const prefix = `PUR-${date}-`;
  const next =
    invoices.filter((invoice) =>
      String(invoice.values.invoiceNumber ?? "").startsWith(prefix),
    ).length + 1;
  return `${prefix}${String(next).padStart(3, "0")}`;
}

export function PurchasesView() {
  const { database, isLoading, error, save } = useLocalDatabase();
  const { products, error: productError } = useProducts();
  const today = useCurrentDay();
  const { role } = useDemoRole();
  const [creating, setCreating] = useState(false);
  const [receivingOrder, setReceivingOrder] = useState<LocalRecord | null>(null);
  const [returningOrder, setReturningOrder] = useState<LocalRecord | null>(null);
  const [returnCounts, setReturnCounts] = useState<Record<string, string>>({});
  const [returnReason, setReturnReason] = useState("");
  const [supplierName, setSupplierName] = useState("");
  const [expectedDate, setExpectedDate] = useState("");
  const [selectedProductId, setSelectedProductId] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [unitPrice, setUnitPrice] = useState(0);
  const [items, setItems] = useState<OrderItem[]>([]);
  const [receiveLines, setReceiveLines] = useState<Record<string, ReceiveLine>>({});
  const [formError, setFormError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [filters, setFilters] =
    useState<AdvancedFilterValues>(emptyAdvancedFilters);

  const orders = useMemo(
    () =>
      [...database.purchaseOrders].sort((a, b) =>
        b.createdAt.localeCompare(a.createdAt),
      ),
    [database.purchaseOrders],
  );
  const suppliers = database.suppliers;
  const activeProducts = products.filter((product) => product.isActive);
  const visibleOrders = orders.filter((order) => {
    const itemsText = getRecordProductText(order);
    const matchingProducts = products.filter((product) =>
      (filters.product === "all" || product.name === filters.product) &&
      (filters.supplier === "all" || product.supplier === filters.supplier) &&
      (filters.manufacturer === "all" || product.manufacturer === filters.manufacturer) &&
      (filters.category === "all" || product.category === filters.category) &&
      (filters.productType === "all" || product.dosageForm === filters.productType),
    );
    const productFiltersActive = filters.product !== "all" ||
      filters.manufacturer !== "all" ||
      filters.category !== "all" ||
      filters.productType !== "all";
    return (
      isDateInAdvancedRange(order.values.orderDate ?? order.values.date, filters) &&
      (!filters.invoiceNumber ||
        String(order.values.orderNumber ?? "").toLocaleLowerCase().includes(filters.invoiceNumber.toLocaleLowerCase()) ||
        String(order.values.invoiceNumber ?? "").toLocaleLowerCase().includes(filters.invoiceNumber.toLocaleLowerCase()) ||
        String(order.values.referenceNumber ?? "").toLocaleLowerCase().includes(filters.invoiceNumber.toLocaleLowerCase())) &&
      (!filters.companyName ||
        String(order.values.supplierName ?? "").toLocaleLowerCase().includes(filters.companyName.trim().toLocaleLowerCase())) &&
      (filters.supplier === "all" ||
        order.values.supplierName === filters.supplier ||
        matchingProducts.some((product) =>
          itemsText.includes(product.id.toLocaleLowerCase()) ||
          itemsText.includes(product.name.toLocaleLowerCase()),
        )) &&
      (filters.invoiceStatus === "all" || order.values.status === filters.invoiceStatus) &&
      (filters.user === "all" || order.values.user === filters.user) &&
      (!productFiltersActive || (matchingProducts.length > 0 && matchingProducts.some((product) =>
        itemsText.includes(product.id.toLocaleLowerCase()) ||
        itemsText.includes(product.name.toLocaleLowerCase()),
      )))
    );
  });
  const supplierOptions = [...new Set(suppliers.map((supplier) => String(supplier.values.name ?? "")))].filter(Boolean);
  const userOptions = [...new Set(orders.map((order) => String(order.values.user ?? "")))].filter(Boolean);
  const orderTotal = items.reduce(
    (total, item) => total + item.quantity * item.unitPrice,
    0,
  );

  function resetOrderForm() {
    setSupplierName("");
    setExpectedDate("");
    setSelectedProductId("");
    setQuantity(1);
    setUnitPrice(0);
    setItems([]);
    setFormError("");
  }

  function downloadPurchaseOrder(order: LocalRecord) {
    const orderItems = parseItems(order);
    const rows = [
      ["شماره سفارش", String(order.values.orderNumber ?? "")],
      ["تاریخ سفارش", String(order.values.orderDate ?? "")],
      ["شرکت پخش", String(order.values.supplierName ?? "")],
      ["وضعیت", String(order.values.status ?? "")],
      ["کالا", "تعداد", "قیمت واحد", "جمع"],
      ...orderItems.map((item) => [
        item.name,
        String(item.quantity),
        String(item.unitPrice),
        String(item.quantity * item.unitPrice),
      ]),
      ["مبلغ کل", String(order.values.total ?? 0)],
    ];
    const csv = `\uFEFF${rows
      .map((row) => row.map((cell) => `"${cell.replaceAll('"', '""')}"`).join(","))
      .join("\r\n")}`;
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `${String(order.values.orderNumber ?? "purchase-order")}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  function addOrderItem() {
    const product = products.find((item) => item.id === selectedProductId);
    if (!product || !Number.isInteger(quantity) || quantity <= 0) {
      setFormError("محصول و تعداد صحیح و بیشتر از صفر را انتخاب کنید.");
      return;
    }
    if (!Number.isFinite(unitPrice) || unitPrice < 0) {
      setFormError("قیمت خرید معتبر نیست.");
      return;
    }
    setItems((current) => {
      const existing = current.find((item) => item.productId === product.id);
      return existing
        ? current.map((item) =>
            item.productId === product.id
              ? { ...item, quantity: item.quantity + quantity, unitPrice }
              : item,
          )
        : [
            ...current,
            {
              productId: product.id,
              name: product.name,
              quantity,
              unitPrice,
              received: 0,
            },
          ];
    });
    setFormError("");
    setSelectedProductId("");
    setQuantity(1);
    setUnitPrice(0);
  }

  function createOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");
    if (!supplierName.trim()) {
      setFormError("شرکت تأمین‌کننده را انتخاب یا وارد کنید.");
      return;
    }
    if (items.length === 0) {
      setFormError("حداقل یک محصول به سفارش اضافه کنید.");
      return;
    }
    const date = localDateKey(new Date());
    const orderNumber = `PO-${date.replaceAll("-", "")}-${String(orders.length + 1).padStart(3, "0")}`;
    const created = save("purchaseOrders", {
      orderNumber,
      orderDate: date,
      supplierName: supplierName.trim(),
      itemsJson: JSON.stringify(items),
      itemsSummary: items
        .map((item) => `${item.name} × ${numberFormatter.format(item.quantity)}`)
        .join("، "),
      total: orderTotal,
      expectedDate,
      status: role === "admin" ? "تأییدشده" : "منتظر تأیید",
      user: role === "admin" ? "مدیر سیستم" : "کارمند داروخانه",
      notes: "",
    });
    if (!created) return;
    if (role !== "admin") {
      addRecord("notifications", {
        title: `سفارش خرید ${orderNumber} منتظر تأیید است`,
        type: "خرید",
        priority: "مهم",
        date,
        description: `${supplierName.trim()} · مبلغ ${formatCurrency(orderTotal)} · ثبت‌شده توسط مسئول خرید`,
        status: "خوانده‌نشده",
        orderId: created.id,
      });
    }
    setCreating(false);
    resetOrderForm();
    setSuccessMessage(`سفارش ${orderNumber} ثبت شد.`);
  }

  function changeStatus(order: LocalRecord) {
    const currentStatus = String(order.values.status ?? "پیش‌نویس");
    if (currentStatus === "منتظر تأیید" && role !== "admin") {
      setFormError("این سفارش منتظر تأیید مدیر است.");
      return;
    }
    if (
      currentStatus === "منتظر تأیید" &&
      role === "admin"
    ) {
      approveOrder(order);
      return;
    }
    const currentIndex = orderStatuses.indexOf(currentStatus);
    if (currentIndex < 0 || currentIndex === orderStatuses.length - 1) return;
    const nextStatus = orderStatuses[currentIndex + 1];
    if (
      save("purchaseOrders", { ...order.values, status: nextStatus }, order)
    ) {
      setSuccessMessage(`وضعیت سفارش به «${nextStatus}» تغییر کرد.`);
    }
  }

  function approveOrder(order: LocalRecord) {
    if (role !== "admin") {
      setFormError("فقط مدیر سیستم می‌تواند سفارش را تأیید کند.");
      return;
    }
    if (
      save("purchaseOrders", { ...order.values, status: "تأییدشده" }, order)
    ) {
      addRecord("notifications", {
        title: `سفارش ${String(order.values.orderNumber ?? "")} تأیید شد`,
        type: "خرید",
        priority: "اطلاع‌رسانی",
        date: localDateKey(new Date()),
        description: `مدیر سیستم سفارش از شرکت ${String(order.values.supplierName ?? "")} را تأیید کرد.`,
        status: "خوانده‌نشده",
        orderId: order.id,
      });
      setSuccessMessage(`سفارش ${String(order.values.orderNumber ?? "")} توسط مدیر تأیید شد.`);
    }
  }

  function openReceive(order: LocalRecord) {
    setFormError("");
    setReceivingOrder(order);
    setReceiveLines(
      Object.fromEntries(
        parseItems(order).map((item) => [
          item.productId,
          {
            quantity: String(Math.max(0, item.quantity - item.received)),
            lotNumber: "",
            expiryDate: "",
            productionDate: "",
            location: "",
            unitPrice: String(item.unitPrice),
          },
        ]),
      ),
    );
  }

  function updateReceiveLine(
    productId: string,
    key: keyof ReceiveLine,
    value: string,
  ) {
    setReceiveLines((current) => ({
      ...current,
      [productId]: { ...current[productId], [key]: value },
    }));
  }

  function openPurchaseReturn(order: LocalRecord) {
    setFormError("");
    setReturningOrder(order);
    setReturnReason("");
    setReturnCounts(
      Object.fromEntries(
        parseItems(order).map((item) => [item.productId, "0"]),
      ),
    );
  }

  function submitPurchaseReturn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!returningOrder) return;
    setFormError("");
    const orderNumber = String(returningOrder.values.orderNumber ?? "");
    const orderItems = parseItems(returningOrder);
    const selected = orderItems
      .map((item) => ({
        item,
        quantity: Number(returnCounts[item.productId] || 0),
      }))
      .filter((entry) => entry.quantity > 0);
    if (selected.length === 0) {
      setFormError("تعداد مرجوعی حداقل یک قلم باید بیشتر از صفر باشد.");
      return;
    }
    if (!returnReason.trim()) {
      setFormError("علت مرجوعی را وارد کنید.");
      return;
    }

    setBusy(true);
    let beforeProducts: Product[] = [];
    let beforeMovements: InventoryMovement[] | undefined;
    let invoice: LocalRecord | undefined;
    let productsWritten = false;
    let movementsWritten = false;
    try {
      beforeProducts = readProducts();
      const movements = readInventoryMovements();
      beforeMovements = movements;
      const returnMoves = movements.filter(
        (movement) =>
          movement.type === "out" &&
          movement.reason === `مرجوعی سفارش ${orderNumber}`,
      );
      const updatedProducts = [...beforeProducts];
      const returnAllocations = selected.map(({ item, quantity }) => {
        if (!Number.isInteger(quantity) || quantity > item.received) {
          throw new Error(`تعداد مرجوعی «${item.name}» معتبر نیست.`);
        }
        const inboundByBatch = new Map<string, number>();
        movements
          .filter(
            (movement) =>
              movement.type === "in" &&
              movement.productId === item.productId &&
              movement.reason === `دریافت سفارش ${orderNumber}`,
          )
          .forEach((movement) =>
            movement.allocations.forEach((allocation) =>
              inboundByBatch.set(
                allocation.batchId,
                (inboundByBatch.get(allocation.batchId) ?? 0) +
                  allocation.quantity,
              ),
            ),
          );
        const alreadyReturned = new Map<string, number>();
        returnMoves
          .filter((movement) => movement.productId === item.productId)
          .forEach((movement) =>
            movement.allocations.forEach((allocation) =>
              alreadyReturned.set(
                allocation.batchId,
                (alreadyReturned.get(allocation.batchId) ?? 0) +
                  allocation.quantity,
              ),
            ),
          );
        const productIndex = updatedProducts.findIndex(
          (product) => product.id === item.productId,
        );
        if (productIndex < 0) {
          throw new Error(`محصول «${item.name}» دیگر در فهرست نیست.`);
        }
        const product = updatedProducts[productIndex];
        let remaining = quantity;
        const allocations: { batchId: string; lotNumber: string; quantity: number }[] = [];
        const batches = [...product.batches].sort((a, b) => {
          if (!a.expiryDate) return 1;
          if (!b.expiryDate) return -1;
          return a.expiryDate.localeCompare(b.expiryDate);
        });
        for (const batch of batches) {
          if (remaining <= 0) break;
          const eligibleReturn = Math.max(
            0,
            (inboundByBatch.get(batch.id) ?? 0) -
              (alreadyReturned.get(batch.id) ?? 0),
          );
          const available = Math.min(eligibleReturn, batch.quantity);
          const allocated = Math.min(available, remaining);
          if (allocated <= 0) continue;
          allocations.push({
            batchId: batch.id,
            lotNumber: batch.lotNumber,
            quantity: allocated,
          });
          remaining -= allocated;
        }
        if (remaining > 0) {
          throw new Error(
            `موجودی باقی‌مانده از همین سفارش برای مرجوعی «${item.name}» کافی نیست.`,
          );
        }
        updatedProducts[productIndex] = {
          ...product,
          batches: product.batches.map((batch) => {
            const allocation = allocations.find(
              (entry) => entry.batchId === batch.id,
            );
            return allocation
              ? { ...batch, quantity: batch.quantity - allocation.quantity }
              : batch;
          }),
          updatedAt: new Date().toISOString(),
        };
        return { item, quantity, allocations };
      });
      const amount = returnAllocations.reduce(
        (sum, entry) => sum + entry.quantity * entry.item.unitPrice,
        0,
      );
      const timestamp = new Date().toISOString();
      const returnNumber = `PR-${localDateKey(new Date()).replaceAll("-", "")}-${String(database.invoices.length + 1).padStart(3, "0")}`;
      writeProducts(updatedProducts);
      productsWritten = true;
      writeInventoryMovements([
        ...beforeMovements,
        ...returnAllocations.map((entry) => ({
          id: makeId(),
          productId: entry.item.productId,
          productName: entry.item.name,
          type: "out" as const,
          quantity: entry.quantity,
          createdAt: timestamp,
          reason: `مرجوعی سفارش ${orderNumber}`,
          allocations: entry.allocations,
          supplierName: String(returningOrder.values.supplierName ?? ""),
          invoiceNumber: returnNumber,
          user: role === "admin" ? "مدیر سیستم" : "کارمند داروخانه",
        })),
      ]);
      movementsWritten = true;
      invoice = addRecord("invoices", {
        type: "مرجوعی خرید",
        invoiceNumber: returnNumber,
        referenceNumber: orderNumber,
        sourceOrderId: returningOrder.id,
        date: localDateKey(new Date()),
        partyName: String(returningOrder.values.supplierName ?? ""),
        supplierName: String(returningOrder.values.supplierName ?? ""),
        itemsSummary: returnAllocations
          .map(({ item, quantity }) => `${item.name} × ${numberFormatter.format(quantity)}`)
          .join("، "),
        itemsJson: JSON.stringify(returnAllocations),
        total: amount,
        paid: 0,
        status: "در انتظار تأیید شرکت",
        notes: returnReason.trim(),
      });
      setReturningOrder(null);
      setSuccessMessage(`مرجوعی ${returnNumber} ثبت شد؛ موجودی و گردش انبار به‌روز شد.`);
    } catch (error) {
      const rollbackErrors: string[] = [];
      if (productsWritten) {
        try {
          writeProducts(beforeProducts);
        } catch {
          rollbackErrors.push("بازگردانی موجودی");
        }
      }
      if (movementsWritten && beforeMovements) {
        try {
          writeInventoryMovements(beforeMovements);
        } catch {
          rollbackErrors.push("بازگردانی گردش انبار");
        }
      }
      if (invoice) {
        try {
          deleteRecord("invoices", invoice.id);
        } catch {
          rollbackErrors.push("حذف سند مرجوعی");
        }
      }
      setFormError(
        rollbackErrors.length
          ? `${error instanceof Error ? error.message : "ثبت مرجوعی ناموفق بود."} همچنین ${rollbackErrors.join("، ")} ناموفق بود؛ داده‌ها را بررسی کنید.`
          : error instanceof Error
            ? error.message
            : "ثبت مرجوعی با خطای غیرمنتظره روبه‌رو شد.",
      );
    } finally {
      setBusy(false);
    }
  }

  function receiveOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!receivingOrder) return;
    setFormError("");
    setSuccessMessage("");
    if (today === null) {
      setFormError("تاریخ دستگاه برای ثبت دریافت هنوز آماده نیست.");
      return;
    }
    const orderedItems = parseItems(receivingOrder);
    if (orderedItems.length === 0) {
      setFormError("اقلام این سفارش قابل خواندن نیست؛ دریافت کالا ممکن نیست.");
      return;
    }
    const receivingItems = orderedItems
      .map((item) => ({
        item,
        line: receiveLines[item.productId],
        count: Number(receiveLines[item.productId]?.quantity || 0),
        price: Number(receiveLines[item.productId]?.unitPrice || 0),
      }))
      .filter(({ count }) => count > 0);
    if (receivingItems.length === 0) {
      setFormError("تعداد دریافتی حداقل یک قلم باید بیشتر از صفر باشد.");
      return;
    }
    const invalid = receivingItems.find(
      ({ item, count, line, price }) =>
        !Number.isInteger(count) ||
        count > item.quantity - item.received ||
        !Number.isFinite(price) ||
        price < 0 ||
        !line?.lotNumber.trim() ||
        !line?.expiryDate ||
        (line.expiryDate && line.expiryDate <= localDateKey(new Date(today))),
    );
    if (invalid) {
      setFormError(
        `تعداد، قیمت، شماره سری ساخت یا تاریخ انقضای «${invalid.item.name}» را بررسی کنید.`,
      );
      return;
    }

    setBusy(true);
    let beforeProducts: Product[] = [];
    let beforeMovements;
    let invoice: LocalRecord | undefined;
    let productsWritten = false;
    let movementsWritten = false;
    try {
      beforeProducts = readProducts();
      beforeMovements = readInventoryMovements();
      const receivedByProduct = new Map(
        receivingItems.map(({ item, count, price, line }) => [
          item.productId,
          { item, count, price, line },
        ]),
      );
      const timestamp = new Date().toISOString();
      const createdBatches = new Map<string, ProductBatch>();
      const updatedProducts: Product[] = beforeProducts.map((product) => {
        const received = receivedByProduct.get(product.id);
        if (!received) return product;
        const batch: ProductBatch = {
          id: makeId(),
          lotNumber: received.line.lotNumber.trim(),
          productionDate: received.line.productionDate,
          expiryDate: received.line.expiryDate,
          quantity: received.count,
          purchasePrice: received.price,
          location: received.line.location.trim(),
        };
        createdBatches.set(product.id, batch);
        return {
          ...product,
          supplier: String(receivingOrder.values.supplierName ?? product.supplier),
          purchasePrice: received.price,
          batches: [...product.batches, batch],
          updatedAt: timestamp,
        };
      });
      if (createdBatches.size !== receivingItems.length) {
        throw new Error("یک یا چند محصول سفارش دیگر در فهرست محصولات وجود ندارد.");
      }

      const updatedItems = orderedItems.map((item) => {
        const received = receivedByProduct.get(item.productId);
        return received
          ? { ...item, received: item.received + received.count }
          : item;
      });
      const allReceived = updatedItems.every(
        (item) => item.received >= item.quantity,
      );
      const newStatus = allReceived ? "دریافت‌شده" : "دریافت ناقص";
      const receivedTotal = receivingItems.reduce(
        (total, received) => total + received.count * received.price,
        0,
      );
      const receiptNumber = nextInvoiceNumber(database.invoices);

      writeProducts(updatedProducts);
      productsWritten = true;
      const movementTimestamp = new Date().toISOString();
      writeInventoryMovements([
        ...beforeMovements,
        ...receivingItems.map(({ item, count }) => {
          const batch = createdBatches.get(item.productId);
          if (!batch) throw new Error(`سری ساخت ${item.name} ایجاد نشد.`);
          return {
            id: makeId(),
            productId: item.productId,
            productName: item.name,
            type: "in" as const,
            quantity: count,
            createdAt: movementTimestamp,
            reason: `دریافت سفارش ${String(receivingOrder.values.orderNumber ?? "")}`,
            allocations: [
              {
                batchId: batch.id,
                lotNumber: batch.lotNumber,
                quantity: count,
              },
            ],
            supplierName: String(receivingOrder.values.supplierName ?? ""),
            invoiceNumber: receiptNumber,
            user: role === "admin" ? "مدیر سیستم" : "کارمند داروخانه",
          };
        }),
      ]);
      movementsWritten = true;
      invoice = addRecord("invoices", {
        type: "خرید",
        invoiceNumber: receiptNumber,
        referenceNumber: String(receivingOrder.values.orderNumber ?? ""),
        date: localDateKey(new Date()),
        partyName: String(receivingOrder.values.supplierName ?? ""),
        supplierName: String(receivingOrder.values.supplierName ?? ""),
        itemsSummary: receivingItems
          .map(({ item, count }) => `${item.name} × ${numberFormatter.format(count)}`)
          .join("، "),
        itemsJson: JSON.stringify(
          receivingItems.map(({ item, count, price }) => ({
            productId: item.productId,
            name: item.name,
            quantity: count,
            unitPrice: price,
          })),
        ),
        subtotal: receivedTotal,
        discount: 0,
        tax: 0,
        shipping: 0,
        total: receivedTotal,
        paid: 0,
        status: "پرداخت‌نشده",
        user: role === "admin" ? "مدیر سیستم" : "کارمند داروخانه",
        orderId: receivingOrder.id,
      });
      const updatedOrder = save(
        "purchaseOrders",
        {
          ...receivingOrder.values,
          itemsJson: JSON.stringify(updatedItems),
          status: newStatus,
        },
        receivingOrder,
      );
      if (!updatedOrder) throw new Error("به‌روزرسانی وضعیت سفارش انجام نشد.");
      setReceivingOrder(null);
      setSuccessMessage(
        `دریافت ثبت شد؛ فاکتور ${receiptNumber} ایجاد و موجودی سری ساخت‌ها به‌روز شد.`,
      );
    } catch (error) {
      const rollbackErrors: string[] = [];
      if (productsWritten) {
        try {
          writeProducts(beforeProducts);
        } catch {
          rollbackErrors.push("بازگردانی موجودی محصولات");
        }
      }
      if (movementsWritten && beforeMovements) {
        try {
          writeInventoryMovements(beforeMovements);
        } catch {
          rollbackErrors.push("بازگردانی گردش انبار");
        }
      }
      if (invoice) {
        try {
          deleteRecord("invoices", invoice.id);
        } catch {
          rollbackErrors.push("حذف فاکتور دریافت");
        }
      }
      setFormError(
        rollbackErrors.length
          ? `${error instanceof Error ? error.message : "ثبت دریافت ناموفق بود."} همچنین ${rollbackErrors.join("، ")} ناموفق بود؛ داده‌ها را دستی بررسی کنید.`
          : error instanceof Error
            ? error.message
            : "ثبت دریافت با خطای غیرمنتظره روبه‌رو شد.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page-stack">
      <div className="page-heading">
        <div>
          <div className="breadcrumbs">
            <Link href="/dashboard">مدیریت</Link>
            <span>/</span>
            <strong>خرید</strong>
          </div>
          <h1>خرید و سفارش‌ها</h1>
          <p>سفارش از شرکت پخش، پیگیری وضعیت و دریافت مرحله‌ای کالا با ثبت سری ساخت.</p>
        </div>
        <button
          className="primary-button"
          onClick={() => {
            resetOrderForm();
            setCreating(true);
          }}
          type="button"
        >
          <Plus size={16} />
          سفارش جدید
        </button>
      </div>
      {(error || productError) && (
        <div className="storage-error" role="alert">
          <CircleAlert size={17} />
          {error || productError}
        </div>
      )}
      {successMessage && (
        <div className="success-banner" role="status">
          <PackageCheck size={17} />
          {successMessage}
        </div>
      )}
      <section className="summary-grid">
        <article className="summary-card">
          <span className="summary-icon summary-icon-green"><ShoppingBag size={18} /></span>
          <span className="summary-label">کل سفارش‌ها</span>
          <strong>{numberFormatter.format(orders.length)}</strong>
          <small>ذخیره‌شده در این مرورگر</small>
        </article>
        <article className="summary-card">
          <span className="summary-icon summary-icon-blue"><Truck size={18} /></span>
          <span className="summary-label">سفارش‌های باز</span>
          <strong>{numberFormatter.format(orders.filter((order) => !["دریافت‌شده", "لغوشده"].includes(String(order.values.status))).length)}</strong>
          <small>نیازمند پیگیری یا دریافت</small>
        </article>
        <article className="summary-card">
          <span className="summary-icon summary-icon-violet"><ArrowDownToLine size={18} /></span>
          <span className="summary-label">دریافت‌های تکمیل‌نشده</span>
          <strong>{numberFormatter.format(orders.filter((order) => order.values.status === "دریافت ناقص").length)}</strong>
          <small>امکان ثبت دریافت بعدی</small>
        </article>
        <article className="summary-card">
          <span className="summary-icon summary-icon-amber"><CircleAlert size={18} /></span>
          <span className="summary-label">مبلغ سفارش‌های باز</span>
          <strong className="summary-currency">{formatCurrency(orders.filter((order) => !["دریافت‌شده", "لغوشده"].includes(String(order.values.status))).reduce((sum, order) => sum + Number(order.values.total || 0), 0))}</strong>
          <small>بر اساس مبلغ ثبت‌شده سفارش‌ها</small>
        </article>
      </section>
      <section className="content-card data-card">
        <div className="table-toolbar">
          <div className="table-title">
            <h2>فهرست سفارش‌ها</h2>
            <span>{numberFormatter.format(visibleOrders.length)} از {numberFormatter.format(orders.length)} مورد</span>
          </div>
        </div>
        <AdvancedFilters
          includeProductSuppliers={false}
          onChange={setFilters}
          products={products}
          show={["period", "invoiceNumber", "companyName", "supplier", "product", "manufacturer", "category", "productType", "user", "invoiceStatus"]}
          suppliers={supplierOptions}
          users={userOptions}
          values={filters}
        />
        <div className="table-scroll">
          <table className="workspace-table">
            <thead>
              <tr>
                <th>شماره سفارش</th>
                <th>شرکت پخش</th>
                <th>تاریخ</th>
                <th>اقلام</th>
                <th>مبلغ</th>
                <th>وضعیت</th>
                <th>عملیات</th>
              </tr>
            </thead>
            <tbody>
              {visibleOrders.map((order) => {
                const status = String(order.values.status ?? "پیش‌نویس");
                const orderItems = parseItems(order);
                const isOpen = !["دریافت‌شده", "لغوشده"].includes(status);
                const canReceive = ["تأییدشده", "در حال ارسال", "دریافت ناقص"].includes(status);
                return (
                  <tr key={order.id}>
                    <td dir="ltr">{String(order.values.orderNumber ?? "—")}</td>
                    <td>{String(order.values.supplierName ?? "—")}</td>
                    <td>{String(order.values.orderDate ?? "—")}</td>
                    <td>{orderItems.length ? `${orderItems.length} قلم · ${orderItems.filter((item) => item.received < item.quantity).length} در انتظار` : String(order.values.itemsSummary ?? "—")}</td>
                    <td>{formatCurrency(Number(order.values.total || 0))}</td>
                    <td><span className={`status-pill ${status === "دریافت‌شده" ? "status-available" : status === "لغوشده" ? "status-out" : status === "دریافت ناقص" ? "status-low" : "status-inactive"}`}>{status}</span></td>
                    <td>
                      <div className="row-actions purchase-actions">
                        {status === "منتظر تأیید" && role === "admin" && (
                          <button
                            aria-label={`تأیید سفارش ${String(order.values.orderNumber ?? "")}`}
                            className="row-action-button"
                            onClick={() => approveOrder(order)}
                            title="تأیید مدیر"
                            type="button"
                          >
                            <PackageCheck size={15} />
                          </button>
                        )}
                        <button
                          aria-label={`دریافت فایل سفارش ${String(order.values.orderNumber ?? "")}`}
                          className="row-action-button"
                          onClick={() => downloadPurchaseOrder(order)}
                          title="دریافت فایل سفارش"
                          type="button"
                        >
                          <Download size={15} />
                        </button>
                        {canReceive && orderItems.some((item) => item.received < item.quantity) && (
                          <button aria-label={`ثبت دریافت ${String(order.values.orderNumber ?? "")}`} className="row-action-button" onClick={() => openReceive(order)} title="ثبت دریافت کالا" type="button"><ArrowDownToLine size={15} /></button>
                        )}
                        {["دریافت‌شده", "دریافت ناقص"].includes(status) &&
                          orderItems.some((item) => item.received > 0) && (
                          <button aria-label={`ثبت مرجوعی سفارش ${String(order.values.orderNumber ?? "")}`} className="row-action-button" onClick={() => openPurchaseReturn(order)} title="ثبت مرجوعی به شرکت" type="button"><ArrowLeft size={15} /></button>
                        )}
                        {isOpen && status !== "دریافت ناقص" && (
                          <button aria-label={`تغییر وضعیت ${String(order.values.orderNumber ?? "")}`} className="row-action-button" onClick={() => changeStatus(order)} title={orderStatuses[orderStatuses.indexOf(status) + 1] ? `تغییر به ${orderStatuses[orderStatuses.indexOf(status) + 1]}` : "تغییر وضعیت"} type="button"><ArrowLeft size={15} /></button>
                        )}
                        {status === "پیش‌نویس" && (
                          <button aria-label={`حذف ${String(order.values.orderNumber ?? "")}`} className="row-action-button is-danger" onClick={() => {
                            if (window.confirm("این سفارش پیش‌نویس حذف شود؟")) {
                              deleteRecord("purchaseOrders", order.id);
                            }
                          }} title="حذف پیش‌نویس" type="button"><X size={15} /></button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!isLoading && visibleOrders.length === 0 && (
            <div className="module-empty-state">
              <span><ShoppingBag size={22} /></span>
              <strong>{orders.length ? "سفارشی با این فیلترها پیدا نشد" : "سفارشی ثبت نشده است"}</strong>
              <small>{orders.length ? "فیلترهای تاریخ، شرکت، محصول یا وضعیت را تغییر دهید." : "سفارش جدید بسازید تا دریافت کالا و ورود موجودی به انبار را پیگیری کنید."}</small>
            </div>
          )}
        </div>
      </section>

      {creating && (
        <div className="dialog-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setCreating(false);
        }}>
          <section aria-labelledby="purchase-create-title" aria-modal="true" className="product-dialog purchase-dialog" role="dialog">
            <header className="dialog-header">
              <div><h2 id="purchase-create-title">ثبت سفارش خرید</h2><p>محصولات و تعداد موردنیاز را انتخاب کنید.</p></div>
              <button aria-label="بستن پنجره" className="icon-button" onClick={() => setCreating(false)} type="button"><X size={18} /></button>
            </header>
            <form className="purchase-form" onSubmit={createOrder}>
              <div className="form-grid">
                <label className="form-field"><span>شرکت تأمین‌کننده</span>
                  <select onChange={(event) => setSupplierName(event.target.value)} required value={supplierName}>
                    <option value="">انتخاب شرکت</option>
                    {suppliers.map((supplier) => <option key={supplier.id} value={String(supplier.values.name ?? "")}>{String(supplier.values.name ?? "شرکت")}</option>)}
                  </select>
                </label>
                <label className="form-field"><span>تاریخ تحویل مورد انتظار</span><input onChange={(event) => setExpectedDate(event.target.value)} type="date" value={expectedDate} /></label>
              </div>
              <div className="purchase-item-entry">
                <label className="form-field"><span>محصول</span>
                  <select onChange={(event) => {
                    setSelectedProductId(event.target.value);
                    const selected = products.find((product) => product.id === event.target.value);
                    if (selected) setUnitPrice(selected.purchasePrice);
                  }} value={selectedProductId}>
                    <option value="">انتخاب محصول</option>
                    {activeProducts.map((product) => <option key={product.id} value={product.id}>{product.name}</option>)}
                  </select>
                </label>
                <label className="form-field"><span>تعداد</span><input min="1" onChange={(event) => setQuantity(Number(event.target.value))} type="number" value={quantity} /></label>
                <label className="form-field"><span>قیمت واحد (تومان)</span><input min="0" onChange={(event) => setUnitPrice(Number(event.target.value))} type="number" value={unitPrice} /></label>
                <button className="secondary-button purchase-add-button" onClick={addOrderItem} type="button"><Plus size={15} />افزودن قلم</button>
              </div>
              <div className="purchase-order-lines">
                {items.map((item) => (
                  <div className="purchase-order-line" key={item.productId}>
                    <strong>{item.name}</strong>
                    <span>{numberFormatter.format(item.quantity)} عدد</span>
                    <span>{formatCurrency(item.unitPrice * item.quantity)}</span>
                    <button aria-label={`حذف ${item.name}`} className="row-action-button is-danger" onClick={() => setItems((current) => current.filter((entry) => entry.productId !== item.productId))} type="button"><X size={15} /></button>
                  </div>
                ))}
                {items.length > 0 && <div className="purchase-order-total"><span>مجموع سفارش</span><strong>{formatCurrency(orderTotal)}</strong></div>}
                {items.length === 0 && <div className="sale-cart-empty">هنوز قلمی به سفارش اضافه نشده است.</div>}
              </div>
              {formError && <p className="form-error" role="alert">{formError}</p>}
              <footer className="dialog-footer">
                <button className="secondary-button" onClick={() => setCreating(false)} type="button">انصراف</button>
                <button className="primary-button" disabled={items.length === 0} type="submit">ثبت سفارش <ArrowLeft size={15} /></button>
              </footer>
            </form>
          </section>
        </div>
      )}

      {receivingOrder && (
        <div className="dialog-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget && !busy) setReceivingOrder(null);
        }}>
          <section aria-labelledby="purchase-receive-title" aria-modal="true" className="product-dialog purchase-dialog" role="dialog">
            <header className="dialog-header">
              <div><h2 id="purchase-receive-title">دریافت کالا · {String(receivingOrder.values.orderNumber ?? "")}</h2><p>تعداد واقعی، شماره سری ساخت و تاریخ انقضای هر قلم را ثبت کنید.</p></div>
              <button aria-label="بستن پنجره" className="icon-button" disabled={busy} onClick={() => setReceivingOrder(null)} type="button"><X size={18} /></button>
            </header>
            <form className="purchase-form" onSubmit={receiveOrder}>
              <div className="purchase-receive-lines">
                {parseItems(receivingOrder).map((item) => {
                  const line = receiveLines[item.productId] ?? { quantity: "0", lotNumber: "", expiryDate: "", productionDate: "", location: "", unitPrice: String(item.unitPrice) };
                  const remaining = Math.max(0, item.quantity - item.received);
                  return (
                    <fieldset className="purchase-receive-item" key={item.productId}>
                      <legend>{item.name}</legend>
                      <p>سفارش: {numberFormatter.format(item.quantity)} · دریافت‌شده: {numberFormatter.format(item.received)} · مانده: {numberFormatter.format(remaining)}</p>
                      <div className="form-grid purchase-receive-grid">
                        <label className="form-field"><span>تعداد این دریافت</span><input max={remaining} min="0" onChange={(event) => updateReceiveLine(item.productId, "quantity", event.target.value)} type="number" value={line.quantity} /></label>
                        <label className="form-field"><span>قیمت خرید واحد</span><input min="0" onChange={(event) => updateReceiveLine(item.productId, "unitPrice", event.target.value)} type="number" value={line.unitPrice} /></label>
                        <label className="form-field"><span>شماره سری ساخت</span><input onChange={(event) => updateReceiveLine(item.productId, "lotNumber", event.target.value)} value={line.lotNumber} /></label>
                        <label className="form-field"><span>تاریخ انقضا</span><input onChange={(event) => updateReceiveLine(item.productId, "expiryDate", event.target.value)} type="date" value={line.expiryDate} /></label>
                        <label className="form-field"><span>تاریخ تولید</span><input onChange={(event) => updateReceiveLine(item.productId, "productionDate", event.target.value)} type="date" value={line.productionDate} /></label>
                        <label className="form-field"><span>محل نگهداری</span><input onChange={(event) => updateReceiveLine(item.productId, "location", event.target.value)} value={line.location} /></label>
                      </div>
                    </fieldset>
                  );
                })}
              </div>
              {formError && <p className="form-error" role="alert">{formError}</p>}
              <footer className="dialog-footer">
                <button className="secondary-button" disabled={busy} onClick={() => setReceivingOrder(null)} type="button">انصراف</button>
                <button className="primary-button" disabled={busy} type="submit">{busy ? "در حال ثبت..." : "تأیید دریافت و ورود به انبار"} <PackageCheck size={15} /></button>
              </footer>
            </form>
          </section>
        </div>
      )}
      {returningOrder && (
        <div className="dialog-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget && !busy) setReturningOrder(null);
        }}>
          <section aria-labelledby="purchase-return-title" aria-modal="true" className="product-dialog purchase-dialog" role="dialog">
            <header className="dialog-header">
              <div><h2 id="purchase-return-title">مرجوعی به شرکت · {String(returningOrder.values.orderNumber ?? "")}</h2><p>حداکثر تعداد قابل مرجوعی از همین سفارش و موجودی بچ‌ها کنترل می‌شود.</p></div>
              <button aria-label="بستن پنجره" className="icon-button" disabled={busy} onClick={() => setReturningOrder(null)} type="button"><X size={18} /></button>
            </header>
            <form className="purchase-form" onSubmit={submitPurchaseReturn}>
              {parseItems(returningOrder).map((item) => (
                <label className="purchase-return-line" key={item.productId}>
                  <span><strong>{item.name}</strong><small>دریافت‌شده: {numberFormatter.format(item.received)} عدد · {formatCurrency(item.unitPrice)} هر عدد</small></span>
                  <input aria-label={`تعداد مرجوعی ${item.name}`} max={item.received} min="0" onChange={(event) => setReturnCounts((current) => ({ ...current, [item.productId]: event.target.value }))} type="number" value={returnCounts[item.productId] ?? "0"} />
                </label>
              ))}
              <label className="form-field">
                <span>علت مرجوعی <b>*</b></span>
                <textarea
                  onChange={(event) => setReturnReason(event.target.value)}
                  required
                  rows={2}
                  value={returnReason}
                />
              </label>
              {formError && <p className="form-error" role="alert">{formError}</p>}
              <footer className="dialog-footer">
                <button className="secondary-button" disabled={busy} onClick={() => setReturningOrder(null)} type="button">انصراف</button>
                <button className="primary-button" disabled={busy} type="submit">{busy ? "در حال ثبت..." : "ثبت مرجوعی و خروج از انبار"} <ArrowLeft size={15} /></button>
              </footer>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}