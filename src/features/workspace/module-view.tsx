"use client";

import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { z } from "zod";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpLeft,
  BellRing,
  Building2,
  CalendarClock,
  Check,
  CircleAlert,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  PackageOpen,
  Plus,
  Search,
  Trash2,
  TrendingDown,
  TrendingUp,
  Users,
  X,
} from "lucide-react";
import { useCurrentDay } from "../../hooks/useCurrentDay";
import { useLocalDatabase } from "../../hooks/useLocalDatabase";
import { useProducts } from "../../hooks/useProducts";
import { useDemoRole } from "../../hooks/useDemoRole";
import type { LocalRecord } from "../../types/local-record";
import type { ModuleDefinition } from "./module-config";
import { RecordForm } from "./record-form";
import { SalesView } from "../sales/sales-view";
import { PurchasesView } from "../purchases/purchases-view";
import { InvoiceDetail } from "../details/invoice-detail";
import {
  readInventoryMovements,
  readStocktakes,
  validateInventoryMovements,
  validateStocktakes,
  writeInventoryMovements,
  writeStocktakes,
} from "../inventory/inventory-storage";
import { readProducts, validateProducts, writeProducts } from "../../lib/products-storage";
import { addRecord, readDatabase, validateDatabase, writeDatabase } from "../../lib/local-database";
import {
  AdvancedFilters,
  type AdvancedFilterKey,
  emptyAdvancedFilters,
  getPeriodRange,
  getRecordProductText,
  isDateInAdvancedRange,
  type AdvancedFilterValues,
} from "./advanced-filters";

const numberFormatter = new Intl.NumberFormat("fa-IR");
const currencyFormatter = new Intl.NumberFormat("fa-IR");

function getStock(product: { batches: { quantity: number }[] }): number {
  return product.batches.reduce((total, batch) => total + batch.quantity, 0);
}

function getDateDays(date: string, today: number): number {
  return Math.ceil(
    (new Date(`${date}T00:00:00`).getTime() - today) / 86_400_000,
  );
}

function formatCurrency(value: unknown): string {
  return `${currencyFormatter.format(Number(value) || 0)} تومان`;
}

function formatDate(value: unknown): string {
  if (typeof value !== "string" || !value) return "—";
  const date = new Date(`${value.slice(0, 10)}T12:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(date);
}

function getDefaultValues(module: ModuleDefinition): Record<string, string | number> {
  if (module.slug === "sales") return { type: "فروش", status: "پرداخت‌شده" };
  if (module.slug === "invoices") return { type: "فروش", status: "پرداخت‌شده" };
  if (module.slug === "purchases") return { status: "پیش‌نویس" };
  if (module.slug === "users") return { status: "فعال" };
  if (module.slug === "notifications") {
    return { status: "خوانده‌نشده", priority: "مهم" };
  }
  return {};
}

function recordMatches(module: ModuleDefinition, record: LocalRecord): boolean {
  if (module.slug === "sales") return record.values.type === "فروش";
  return true;
}

function RecordValueCell({
  value,
  kind,
}: {
  value: unknown;
  kind?: "currency" | "date" | "status" | "boolean";
}) {
  if (kind === "currency") return <>{formatCurrency(value)}</>;
  if (kind === "date") return <>{formatDate(value)}</>;
  if (kind === "boolean") {
    return (
      <span className={`status-pill${value ? " status-available" : " status-inactive"}`}>
        {value ? "بله" : "خیر"}
      </span>
    );
  }
  if (kind === "status") {
    const text = String(value || "ثبت نشده");
    const normalized = text.includes("لغو") || text.includes("منقضی")
      ? "status-out"
      : text.includes("ناقص") || text.includes("معلق") || text.includes("خوانده‌نشده")
        ? "status-low"
        : text.includes("پرداخت‌شده") || text.includes("دریافت‌شده") || text === "فعال" || text === "فروش"
          ? "status-available"
          : "status-inactive";
    return <span className={`status-pill ${normalized}`}>{text}</span>;
  }
  return <>{String(value ?? "—") || "—"}</>;
}

function formatCSVCell(value: unknown): string {
  const text = String(value ?? "");
  return `"${text.replaceAll('"', '""')}"`;
}

function downloadCSV(
  module: ModuleDefinition,
  records: LocalRecord[],
): void {
  const rows = [
    module.columns.map((column) => column.label),
    ...records.map((record) =>
      module.columns.map((column) => record.values[column.key] ?? ""),
    ),
  ];
  const csv = `\uFEFF${rows.map((row) => row.map(formatCSVCell).join(",")).join("\r\n")}`;
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `${module.slug}-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

function ExpiryView() {
  const { products, isLoading, error } = useProducts();
  const today = useCurrentDay();
  const [range, setRange] = useState("all");
  const [filters, setFilters] =
    useState<AdvancedFilterValues>(emptyAdvancedFilters);
  const batches = products.flatMap((product) =>
    product.batches
      .filter((batch) => batch.quantity > 0 && batch.expiryDate && today !== null)
      .map((batch) => ({
        product,
        batch,
        days: today === null ? 0 : getDateDays(batch.expiryDate, today),
      })),
  );
  const filtered = batches.filter((item) => {
    if (range === "expired" && item.days >= 0) return false;
    if (range === "30" && !(item.days >= 0 && item.days <= 30)) return false;
    if (range === "60" && !(item.days > 30 && item.days <= 60)) return false;
    if (range === "90" && !(item.days > 60 && item.days <= 90)) return false;
    return (
      (filters.supplier === "all" || item.product.supplier === filters.supplier) &&
      (filters.manufacturer === "all" || item.product.manufacturer === filters.manufacturer) &&
      (filters.category === "all" || item.product.category === filters.category) &&
      (filters.product === "all" || item.product.name === filters.product) &&
      (!filters.expiryFrom || item.batch.expiryDate >= filters.expiryFrom) &&
      (!filters.expiryTo || item.batch.expiryDate <= filters.expiryTo)
    );
  }).sort((a, b) => a.days - b.days);

  return (
    <div className="page-stack">
      <PageHeading
        description="سری ساخت‌های منقضی یا نزدیک انقضا را با موجودی هر بچ بررسی کنید."
        title="مدیریت تاریخ انقضا"
      />
      {error && <ErrorBanner message={error} />}
      <div className="expiry-range-tabs">
        {[
          ["all", "همه سری‌ها"],
          ["expired", "منقضی‌شده"],
          ["30", "تا ۳۰ روز"],
          ["60", "۳۱ تا ۶۰ روز"],
          ["90", "۶۱ تا ۹۰ روز"],
        ].map(([value, label]) => (
          <button
            aria-pressed={range === value}
            className={range === value ? "is-selected" : ""}
            key={value}
            onClick={() => setRange(value)}
            type="button"
          >
            {label}
          </button>
        ))}
      </div>
      <AdvancedFilters
        onChange={setFilters}
        products={products}
        show={["supplier", "manufacturer", "category", "product", "expiry"]}
        values={filters}
      />
      <section className="content-card data-card">
        <div className="table-scroll">
          <table className="workspace-table">
            <thead>
              <tr>
                <th>محصول</th>
                <th>سری ساخت</th>
                <th>موجودی</th>
                <th>محل نگهداری</th>
                <th>تاریخ انقضا</th>
                <th>وضعیت</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(({ product, batch, days }) => (
                <tr key={batch.id}>
                  <td>{product.name}</td>
                  <td dir="ltr">{batch.lotNumber || "—"}</td>
                  <td>{numberFormatter.format(batch.quantity)} {product.unit}</td>
                  <td>{batch.location || "—"}</td>
                  <td>{formatDate(batch.expiryDate)}</td>
                  <td>
                    <span
                      className={`status-pill ${
                        days < 0
                          ? "status-out"
                          : days <= 30
                            ? "status-low"
                            : "status-available"
                      }`}
                    >
                      {days < 0
                        ? "منقضی‌شده"
                        : days === 0
                          ? "انقضا امروز"
                          : `${numberFormatter.format(days)} روز`}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!isLoading && filtered.length === 0 && (
            <EmptyTable message="در این بازه سری ساختی برای نمایش وجود ندارد." />
          )}
          {isLoading && <div className="table-loading">در حال بررسی سری ساخت‌ها...</div>}
        </div>
      </section>
      <p className="local-data-caption">
        نمایش تاریخ‌ها بر اساس تقویم شمسی است؛ مقایسه انقضا با تاریخ دستگاه انجام
        می‌شود.
      </p>
    </div>
  );
}

function ReportsView() {
  const { database, isLoading, error } = useLocalDatabase();
  const { products } = useProducts();
  const [period, setPeriod] = useState("month");
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");
  const [filters, setFilters] =
    useState<AdvancedFilterValues>(emptyAdvancedFilters);
  const periodRange = getPeriodRange(period);
  const startDate = period === "custom" ? customStart : periodRange.from;
  const endDate = period === "custom" ? customEnd : periodRange.to;
  const withinRange = (record: LocalRecord) => {
    const date = String(record.values.date ?? record.values.orderDate ?? "");
    return (
      !date ||
      ((!startDate || date.slice(0, 10) >= startDate) &&
        (!endDate || date.slice(0, 10) <= endDate))
    );
  };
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
  const matchesReportFilters = (record: LocalRecord) => {
    const text = getRecordProductText(record);
    const recordParty = String(record.values.partyName ?? record.values.customerName ?? record.values.supplierName ?? "");
    const supplierMatches = filters.supplier === "all" ||
      record.values.supplierName === filters.supplier ||
      matchingProducts.some((product) =>
        text.includes(product.id.toLocaleLowerCase()) ||
        text.includes(product.name.toLocaleLowerCase()),
      );
    return (
      withinRange(record) &&
      (!filters.invoiceNumber || String(record.values.invoiceNumber ?? record.values.orderNumber ?? "").toLocaleLowerCase().includes(filters.invoiceNumber.toLocaleLowerCase())) &&
      (filters.party === "all" || recordParty === filters.party) &&
      supplierMatches &&
      (filters.paymentMethod === "all" ||
        (record.values.paymentMethod ?? record.values.method) === filters.paymentMethod) &&
      (filters.invoiceStatus === "all" || record.values.status === filters.invoiceStatus) &&
      (filters.user === "all" || record.values.user === filters.user) &&
      (!productFiltersActive || (matchingProducts.length > 0 && matchingProducts.some((product) =>
        text.includes(product.id.toLocaleLowerCase()) ||
        text.includes(product.name.toLocaleLowerCase()),
      )))
    );
  };
  const sales = database.invoices.filter(
    (record) =>
      record.values.type === "فروش" &&
      matchesReportFilters(record) &&
      record.values.status !== "لغوشده",
  );
  const salesReturns = database.invoices.filter(
    (record) =>
      record.values.type === "مرجوعی فروش" &&
      matchesReportFilters(record),
  );
  const purchases = database.invoices.filter(
    (record) =>
      record.values.type === "خرید" &&
      matchesReportFilters(record) &&
      record.values.status !== "لغوشده",
  );
  const income = database.finance.filter(
    (record) =>
      record.values.type === "درآمد" && matchesReportFilters(record),
  );
  const expenses = database.finance.filter(
    (record) =>
      record.values.type === "هزینه" && matchesReportFilters(record),
  );
  const salesSubtotal = sales.reduce(
    (total, record) => total + (Number(record.values.total) || 0),
    0,
  );
  const salesReturnTotal = salesReturns.reduce(
    (total, record) => total + (Number(record.values.total) || 0),
    0,
  );
  const salesTotal = Math.max(0, salesSubtotal - salesReturnTotal);
  const purchasesTotal = purchases.reduce(
    (total, record) => total + (Number(record.values.total) || 0),
    0,
  );
  const otherIncome = income.reduce(
    (total, record) => total + (Number(record.values.amount) || 0),
    0,
  );
  const expenseTotal = expenses.reduce(
    (total, record) => total + (Number(record.values.amount) || 0),
    0,
  );
  const activeProducts = products.filter((product) =>
    product.isActive &&
    (filters.supplier === "all" || product.supplier === filters.supplier) &&
    (filters.manufacturer === "all" || product.manufacturer === filters.manufacturer) &&
    (filters.category === "all" || product.category === filters.category) &&
    (filters.product === "all" || product.name === filters.product) &&
    (filters.productType === "all" || product.dosageForm === filters.productType),
  );
  const categoryCounts = activeProducts.reduce<Record<string, number>>(
    (result, product) => {
      result[product.category] = (result[product.category] ?? 0) + 1;
      return result;
    },
    {},
  );
  const maxCategoryCount = Math.max(1, ...Object.values(categoryCounts));
  const hasSales = sales.length > 0 || salesReturns.length > 0;
  const hasFinance = income.length > 0 || expenses.length > 0;

  const reportCustomers = [...new Set(database.customers.map((customer) => String(customer.values.name ?? "")))].filter(Boolean);
  const reportUsers = [...new Set(database.users.map((user) => String(user.values.name ?? "")))].filter(Boolean);

  return (
    <div className="page-stack">
      <PageHeading
        description="نمای خلاصه از فروش، خرید و گردش مالی ثبت‌شده در این مرورگر."
        title="گزارش‌ها و تحلیل"
        action={
          <select
            aria-label="بازه گزارش"
            className="report-period-select"
            onChange={(event) => setPeriod(event.target.value)}
            value={period}
          >
            <option value="all">همه تاریخ‌ها</option>
            <option value="today">امروز</option>
            <option value="yesterday">دیروز</option>
            <option value="week">این هفته</option>
            <option value="last-week">هفته گذشته</option>
            <option value="month">ماه جاری</option>
            <option value="last-month">ماه گذشته</option>
            <option value="quarter">سه ماه اخیر</option>
            <option value="half-year">شش ماه اخیر</option>
            <option value="year">امسال</option>
            <option value="last-year">سال گذشته</option>
            <option value="custom">بازه دلخواه</option>
          </select>
        }
      />
      {period === "custom" && (
        <div className="report-custom-range">
          <label>از تاریخ<input onChange={(event) => setCustomStart(event.target.value)} type="date" value={customStart} /></label>
          <label>تا تاریخ<input onChange={(event) => setCustomEnd(event.target.value)} type="date" value={customEnd} /></label>
        </div>
      )}
      <AdvancedFilters
        onChange={setFilters}
        parties={reportCustomers}
        products={products}
        show={["invoiceNumber", "party", "supplier", "product", "manufacturer", "category", "productType", "user", "paymentMethod", "invoiceStatus"]}
        suppliers={[...new Set(database.suppliers.map((supplier) => String(supplier.values.name ?? "")))].filter(Boolean)}
        users={reportUsers}
        values={filters}
      />
      {error && <ErrorBanner message={error} />}
      <section className="summary-grid report-summary">
        <MetricCard
          color="green"
          icon={<ArrowUpLeft size={18} />}
          label="فروش ثبت‌شده"
          value={isLoading ? "—" : formatCurrency(salesTotal)}
          note={`${numberFormatter.format(sales.length)} فاکتور فروش`}
        />
        <MetricCard
          color="blue"
          icon={<ArrowDownLeft size={18} />}
          label="خرید ثبت‌شده"
          value={isLoading ? "—" : formatCurrency(purchasesTotal)}
          note={`${numberFormatter.format(purchases.length)} سفارش / فاکتور`}
        />
        <MetricCard
          color="violet"
          icon={<TrendingUp size={18} />}
          label="درآمد متفرقه"
          value={isLoading ? "—" : formatCurrency(otherIncome)}
          note="جدا از مبلغ فروش"
        />
        <MetricCard
          color="amber"
          icon={<TrendingDown size={18} />}
          label="هزینه ثبت‌شده"
          value={isLoading ? "—" : formatCurrency(expenseTotal)}
          note="بدون احتساب خرید کالا"
        />
      </section>
      <div className="reports-grid">
        <section className="content-card report-card">
          <SectionHeading
            eyebrow="تحلیل مالی"
            title="درآمد، هزینه و سود عملیاتی"
          />
          {!hasFinance && !hasSales ? (
            <EmptyTable message="برای نمایش روند، فاکتور فروش و تراکنش مالی ثبت کنید." />
          ) : (
            <div className="report-bars">
              {[
                { label: "فروش", value: salesTotal, color: "bar-green" },
                { label: "درآمد", value: otherIncome, color: "bar-blue" },
                { label: "هزینه", value: expenseTotal + purchasesTotal, color: "bar-amber" },
                { label: "مانده عملیاتی*", value: salesTotal + otherIncome - expenseTotal - purchasesTotal, color: "bar-violet" },
              ].map((item) => (
                <div className="report-bar-row" key={item.label}>
                  <span>{item.label}</span>
                  <div className="report-bar-track">
                    <i
                      className={item.color}
                      style={{
                        width: `${Math.min(100, Math.abs(item.value) / Math.max(1, salesTotal, purchasesTotal, otherIncome, expenseTotal) * 100)}%`,
                      }}
                    />
                  </div>
                  <strong>{formatCurrency(item.value)}</strong>
                </div>
              ))}
              <p className="report-footnote">
                * این عدد سود ناخالص حسابداری نیست؛ خرید و فروش اعتباری در جریان نقدی تفاوت دارند.
              </p>
            </div>
          )}
        </section>
        <section className="content-card report-card">
          <SectionHeading eyebrow="ترکیب کاتالوگ" title="محصولات بر اساس دسته" />
          {Object.keys(categoryCounts).length === 0 ? (
            <EmptyTable message="پس از ثبت محصول، دسته‌بندی‌ها نمایش داده می‌شوند." />
          ) : (
            <div className="category-report">
              {Object.entries(categoryCounts).map(([name, count]) => (
                <div className="category-report-row" key={name}>
                  <div>
                    <span>{name}</span>
                    <strong>{numberFormatter.format(count)}</strong>
                  </div>
                  <i>
                    <b style={{ width: `${(count / maxCategoryCount) * 100}%` }} />
                  </i>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
      <section className="content-card data-card">
        <SectionHeading eyebrow="بازه انتخاب‌شده" title="آخرین فاکتورها" />
        <div className="table-scroll">
          <table className="workspace-table">
            <thead>
              <tr>
                <th>شماره</th>
                <th>نوع</th>
                <th>تاریخ</th>
                <th>طرف حساب</th>
                <th>مبلغ</th>
                <th>وضعیت</th>
              </tr>
            </thead>
            <tbody>
              {database.invoices
                .filter(matchesReportFilters)
                .slice(0, 8)
                .map((record) => (
                  <tr key={record.id}>
                    <td>{String(record.values.invoiceNumber ?? "—")}</td>
                    <td>{String(record.values.type ?? "—")}</td>
                    <td>{formatDate(record.values.date)}</td>
                    <td>{String(record.values.partyName ?? record.values.customerName ?? record.values.supplierName ?? "—")}</td>
                    <td>{formatCurrency(record.values.total)}</td>
                    <td>{String(record.values.status ?? "—")}</td>
                  </tr>
                ))}
            </tbody>
          </table>
          {database.invoices.filter(matchesReportFilters).length === 0 && (
            <EmptyTable message="در این بازه فاکتوری ثبت نشده است." />
          )}
        </div>
      </section>
      <p className="local-data-caption">
        گزارش‌های محلی هستند. سود ناخالص هر کالا به بهای تمام‌شده همان بچ و اطلاعات مرجوعی نیاز دارد؛ در این نسخه از روی فروش تخمین زده نمی‌شود.
      </p>
    </div>
  );
}

function NotificationsView() {
  const { database, isLoading, error, save } = useLocalDatabase();
  const { role } = useDemoRole();
  const { products } = useProducts();
  const today = useCurrentDay();
  const computedAlerts = products.flatMap((product) => {
    const stock = getStock(product);
    const lowStock =
      product.isActive && stock <= product.minStock
        ? [
            {
              id: `stock-${product.id}`,
              title: stock === 0 ? `اتمام موجودی ${product.name}` : `موجودی کم ${product.name}`,
              description: `موجودی ${numberFormatter.format(stock)} ${product.unit} است.`,
              priority: stock === 0 ? "بحرانی" : "مهم",
              date: "",
              type: "موجودی کم",
              status: "خوانده‌نشده",
            },
          ]
        : [];
    const expiring = today === null
      ? []
      : product.batches
          .filter(
            (batch) =>
              batch.quantity > 0 &&
              batch.expiryDate &&
              getDateDays(batch.expiryDate, today) <= 90,
          )
          .map((batch) => ({
            id: `expiry-${batch.id}`,
            title: `${product.name} · ${batch.lotNumber || "سری ساخت"}`,
            description:
              getDateDays(batch.expiryDate, today) < 0
                ? "این سری ساخت منقضی شده است."
                : `${numberFormatter.format(getDateDays(batch.expiryDate, today))} روز تا انقضا`,
            priority:
              getDateDays(batch.expiryDate, today) <= 30 ? "بحرانی" : "مهم",
            date: batch.expiryDate,
            type:
              getDateDays(batch.expiryDate, today) < 0
                ? "انقضای گذشته"
                : "انقضا",
            status: "خوانده‌نشده",
          }));
    return [...lowStock, ...expiring];
  });
  const storedAlerts = database.notifications.map((record) => ({
    id: record.id,
    record,
    title: String(record.values.title ?? "اعلان"),
    description: String(record.values.description ?? ""),
    priority: String(record.values.priority ?? "مهم"),
    date: String(record.values.date ?? ""),
    type: String(record.values.type ?? "اطلاع‌رسانی"),
    status: String(record.values.status ?? "خوانده‌نشده"),
  }));
  const payableInvoices = database.invoices
    .filter((record) => record.values.type === "خرید")
    .filter((record) => {
      const balance =
        Number(record.values.total || 0) - Number(record.values.paid || 0);
      return balance > 0 && record.values.status !== "لغوشده";
    })
    .map((record) => ({
      id: `debt-${record.id}`,
      title: `بدهی فاکتور ${String(record.values.invoiceNumber ?? "")}`,
      description: `${String(record.values.supplierName ?? record.values.partyName ?? "شرکت پخش")} · مانده ${formatCurrency(Number(record.values.total || 0) - Number(record.values.paid || 0))}`,
      priority: "مهم",
      date: String(record.values.dueDate ?? ""),
      type: "بدهی",
      status: "خوانده‌نشده",
      record: undefined,
    }));
  const openOrders = database.purchaseOrders
    .filter((record) =>
      ["تأییدشده", "در حال ارسال", "دریافت ناقص"].includes(
        String(record.values.status ?? ""),
      ),
    )
    .map((record) => ({
      id: `purchase-${record.id}`,
      title: `سفارش ${String(record.values.orderNumber ?? "")} در انتظار دریافت`,
      description: `${String(record.values.supplierName ?? "شرکت پخش")} · ${String(record.values.status ?? "")}`,
      priority: "اطلاع‌رسانی",
      date: String(record.values.expectedDate ?? ""),
      type: "خرید",
      status: "خوانده‌نشده",
      record: undefined,
    }));
  const alerts = [
    ...computedAlerts.map((item) => ({ ...item, record: undefined })),
    ...storedAlerts,
    ...payableInvoices,
    ...openOrders,
  ].sort((a, b) => {
    const priority = (value: string) =>
      value === "بحرانی" ? 0 : value === "مهم" ? 1 : 2;
    return priority(a.priority) - priority(b.priority);
  });

  function markRead(record: LocalRecord) {
    save("notifications", { ...record.values, status: "خوانده‌شده" }, record);
  }

  function approvePurchase(record: LocalRecord) {
    if (role !== "admin") return;
    const orderId = String(record.values.orderId ?? "");
    const order = database.purchaseOrders.find((item) => item.id === orderId);
    if (!order) return;
    const approved = save(
      "purchaseOrders",
      { ...order.values, status: "تأییدشده" },
      order,
    );
    if (approved) {
      markRead(record);
      addRecord("notifications", {
        title: `سفارش ${String(order.values.orderNumber ?? "")} تأیید شد`,
        type: "خرید",
        priority: "اطلاع‌رسانی",
        date: new Date().toISOString().slice(0, 10),
        description: "مدیر سیستم سفارش را تأیید کرد.",
        status: "خوانده‌نشده",
        orderId: order.id,
      });
    }
  }

  return (
    <div className="page-stack">
      <PageHeading
        description="هشدارهای خودکار محصولات و اعلان‌های ثبت‌شده را پیگیری کنید."
        title="اعلان‌ها و هشدارها"
        action={
          <span className="date-chip">
            <BellRing size={15} />
            {numberFormatter.format(alerts.filter((item) => item.status !== "خوانده‌شده").length)} مورد نیازمند بررسی
          </span>
        }
      />
      {error && <ErrorBanner message={error} />}
      <div className="notification-summary">
        <CircleAlert size={18} />
        <span>
          هشدارهای موجودی، انقضا، بدهی خرید و سفارش‌های در انتظار دریافت به‌صورت
          خودکار از روی داده‌های محلی محاسبه می‌شوند.
        </span>
      </div>
      <section className="content-card notification-list">
        {alerts.map((alert) => (
          <article className="notification-row" key={alert.id}>
            <span className={`notification-priority priority-${alert.priority === "بحرانی" ? "critical" : alert.priority === "مهم" ? "high" : "normal"}`}>
              <AlertTriangle size={17} />
            </span>
            <div className="notification-copy">
              <div>
                <strong>{alert.title}</strong>
                <span className="status-pill status-inactive">{alert.type}</span>
              </div>
              <p>{alert.description}</p>
              {alert.date && <small>{formatDate(alert.date)}</small>}
            </div>
            {alert.record && alert.status !== "خوانده‌شده" && (
              <div className="row-actions">
                {role === "admin" && alert.record.values.orderId && (
                  <button
                    aria-label={`تأیید ${alert.title}`}
                    className="row-action-button"
                    onClick={() => approvePurchase(alert.record!)}
                    title="تأیید مدیر"
                    type="button"
                  >
                    <PackageOpen size={17} />
                  </button>
                )}
                <button
                  aria-label={`علامت‌گذاری ${alert.title} به‌عنوان خوانده‌شده`}
                  className="row-action-button"
                  onClick={() => markRead(alert.record!)}
                  type="button"
                >
                  <Check size={17} />
                </button>
              </div>
            )}
          </article>
        ))}
        {!isLoading && alerts.length === 0 && (
          <EmptyTable message="هشداری ثبت نشده است. وضعیت موجودی و تاریخ انقضا مناسب است." />
        )}
        {isLoading && <div className="table-loading">در حال بررسی اعلان‌ها...</div>}
      </section>
    </div>
  );
}

type SupplierTab =
  | "overview"
  | "invoices"
  | "orders"
  | "payments"
  | "returns"
  | "performance";

type CustomerTab = "overview" | "invoices" | "transactions";

function CustomerProfile({
  customer,
  database,
  onClose,
}: {
  customer: LocalRecord;
  database: ReturnType<typeof useLocalDatabase>["database"];
  onClose: () => void;
}) {
  const [tab, setTab] = useState<CustomerTab>("overview");
  const name = String(customer.values.name ?? "");
  const matches = (record: LocalRecord) =>
    String(record.values.customerName ?? record.values.partyName ?? "") === name;
  const invoices = database.invoices.filter(
    (record) => record.values.type === "فروش" && matches(record),
  );
  const returns = database.invoices.filter(
    (record) =>
      record.values.type === "مرجوعی فروش" &&
      String(record.values.customerName ?? "") === name,
  );
  const transactions = database.finance.filter(matches);
  const balance = invoices.reduce(
    (sum, invoice) =>
      sum +
      Math.max(
        0,
        Number(invoice.values.total || 0) -
          Number(invoice.values.paid || 0) -
          Number(invoice.values.returnedAmount || 0),
      ),
    0,
  );
  const totalSpent = Math.max(
    0,
    invoices.reduce((sum, invoice) => sum + Number(invoice.values.total || 0), 0) -
      returns.reduce((sum, invoice) => sum + Number(invoice.values.total || 0), 0),
  );

  return (
    <div className="dialog-backdrop supplier-profile-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section aria-labelledby="customer-profile-title" aria-modal="true" className="product-dialog supplier-profile-dialog" role="dialog">
        <header className="dialog-header">
          <div className="supplier-profile-heading">
            <span className="supplier-profile-icon"><Users size={20} /></span>
            <span><h2 id="customer-profile-title">{name}</h2><p>{String(customer.values.category ?? "مشتری")}</p></span>
          </div>
          <button aria-label="بستن پروفایل" className="icon-button" onClick={onClose} type="button"><X size={18} /></button>
        </header>
        <section className="supplier-stats">
          <MetricCard color="green" icon={<TrendingUp size={18} />} label="مجموع خرید" value={formatCurrency(totalSpent)} note={`${numberFormatter.format(invoices.length)} فاکتور`} />
          <MetricCard color="blue" icon={<FileSpreadsheet size={18} />} label="مانده حساب" value={formatCurrency(balance)} note="مطالبات پرداخت‌نشده" />
          <MetricCard color="violet" icon={<Check size={18} />} label="سقف اعتبار" value={formatCurrency(customer.values.creditLimit)} note="بر اساس اطلاعات مشتری" />
          <MetricCard color="amber" icon={<CalendarClock size={18} />} label="مرجوعی" value={formatCurrency(returns.reduce((sum, item) => sum + Number(item.values.total || 0), 0))} note={`${numberFormatter.format(returns.length)} سند مرجوعی`} />
        </section>
        <nav aria-label="بخش‌های پروفایل مشتری" className="supplier-profile-tabs">
          {([
            ["overview", "اطلاعات مشتری"],
            ["invoices", "سوابق خرید"],
            ["transactions", "تراکنش‌ها"],
          ] as const).map(([id, title]) => (
            <button aria-pressed={tab === id} className={tab === id ? "is-selected" : ""} key={id} onClick={() => setTab(id)} type="button">{title}</button>
          ))}
        </nav>
        {tab === "overview" ? (
          <div className="supplier-info-grid">
            {[
              ["شماره موبایل", customer.values.phone],
              ["کد ملی", customer.values.nationalId],
              ["دسته‌بندی", customer.values.category],
              ["نشانی", customer.values.address],
              ["توضیحات", customer.values.notes],
            ].map(([label, value]) => <div key={String(label)}><small>{label}</small><strong>{String(value || "ثبت نشده")}</strong></div>)}
          </div>
        ) : (
          <div className="supplier-profile-records">
            {(tab === "invoices" ? invoices : transactions).length === 0 ? (
              <EmptyTable message="برای این مشتری سابقه‌ای ثبت نشده است." />
            ) : (
              <div className="table-scroll">
                <table className="workspace-table">
                  <thead><tr><th>شماره / شرح</th><th>تاریخ</th><th>مبلغ</th><th>وضعیت</th></tr></thead>
                  <tbody>{(tab === "invoices" ? invoices : transactions).map((record) => (
                    <tr key={record.id}>
                      <td>{String(record.values.invoiceNumber ?? record.values.title ?? "—")}</td>
                      <td>{formatDate(record.values.date)}</td>
                      <td>{formatCurrency(record.values.total ?? record.values.amount)}</td>
                      <td>{String(record.values.status ?? record.values.type ?? "—")}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

function SupplierProfile({
  supplier,
  database,
  onClose,
}: {
  supplier: LocalRecord;
  database: ReturnType<typeof useLocalDatabase>["database"];
  onClose: () => void;
}) {
  const [tab, setTab] = useState<SupplierTab>("overview");
  const name = String(supplier.values.name ?? "");
  const matches = (record: LocalRecord) =>
    String(record.values.supplierName ?? record.values.partyName ?? "") === name;
  const invoices = database.invoices.filter(
    (record) => record.values.type === "خرید" && matches(record),
  );
  const orders = database.purchaseOrders.filter(matches);
  const payments = database.finance.filter(
    (record) => record.values.type === "پرداخت" && matches(record),
  );
  const returns = database.invoices.filter(
    (record) =>
      String(record.values.type ?? "").includes("مرجوع") && matches(record),
  );
  const purchased = invoices.reduce(
    (sum, invoice) => sum + Number(invoice.values.total || 0),
    0,
  );
  const invoicePaid = invoices.reduce(
    (sum, invoice) => sum + Number(invoice.values.paid || 0),
    0,
  );
  const invoiceIds = new Set(invoices.map((invoice) => invoice.id));
  const paidSeparately = payments
    .filter(
      (payment) =>
        typeof payment.values.invoiceId !== "string" ||
        !invoiceIds.has(payment.values.invoiceId),
    )
    .reduce(
    (sum, payment) => sum + Number(payment.values.amount || 0),
    0,
    );
  const outstanding = Math.max(0, purchased - invoicePaid - paidSeparately);
  const openOrders = orders.filter(
    (order) => !["دریافت‌شده", "لغوشده"].includes(String(order.values.status)),
  );

  const tabs: { id: SupplierTab; title: string }[] = [
    { id: "overview", title: "اطلاعات شرکت" },
    { id: "invoices", title: "فاکتورهای خرید" },
    { id: "orders", title: "سفارش‌ها" },
    { id: "payments", title: "پرداخت‌ها" },
    { id: "returns", title: "مرجوعی‌ها" },
    { id: "performance", title: "عملکرد" },
  ];

  return (
    <div className="dialog-backdrop supplier-profile-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section aria-labelledby="supplier-profile-title" aria-modal="true" className="product-dialog supplier-profile-dialog" role="dialog">
        <header className="dialog-header">
          <div className="supplier-profile-heading">
            <span className="supplier-profile-icon"><Building2 size={20} /></span>
            <span>
              <h2 id="supplier-profile-title">{name}</h2>
              <p>{String(supplier.values.brandName ?? "پروفایل شرکت تأمین‌کننده")}</p>
            </span>
          </div>
          <button aria-label="بستن پروفایل" className="icon-button" onClick={onClose} type="button"><X size={18} /></button>
        </header>
        <section className="supplier-stats">
          <MetricCard color="green" icon={<TrendingUp size={18} />} label="مجموع خرید" value={formatCurrency(purchased)} note={`${numberFormatter.format(invoices.length)} فاکتور`} />
          <MetricCard color="blue" icon={<Check size={18} />} label="پرداخت‌های ثبت‌شده" value={formatCurrency(invoicePaid + paidSeparately)} note={`${numberFormatter.format(payments.length)} تراکنش`} />
          <MetricCard color="amber" icon={<CalendarClock size={18} />} label="مانده فاکتورها" value={formatCurrency(outstanding)} note="پس از کسر پرداخت‌ها" />
          <MetricCard color="violet" icon={<PackageOpen size={18} />} label="سفارش‌های باز" value={numberFormatter.format(openOrders.length)} note={`${numberFormatter.format(orders.length)} سفارش ثبت‌شده`} />
        </section>
        <nav aria-label="بخش‌های پروفایل شرکت" className="supplier-profile-tabs">
          {tabs.map((item) => (
            <button aria-pressed={tab === item.id} className={tab === item.id ? "is-selected" : ""} key={item.id} onClick={() => setTab(item.id)} type="button">{item.title}</button>
          ))}
        </nav>
        {tab === "overview" ? (
          <div className="supplier-info-grid">
            {[
              ["نام تجاری", supplier.values.brandName],
              ["شناسه ملی", supplier.values.nationalId],
              ["شماره اقتصادی", supplier.values.economicId],
              ["شماره تماس", supplier.values.phone],
              ["ایمیل", supplier.values.email],
              ["نماینده فروش", supplier.values.contactPerson],
              ["نشانی", supplier.values.address],
              ["حساب بانکی", supplier.values.bankAccount],
            ].map(([label, value]) => (
              <div key={String(label)}><small>{label}</small><strong>{String(value || "ثبت نشده")}</strong></div>
            ))}
          </div>
        ) : tab === "performance" ? (
          <div className="supplier-info-grid supplier-performance">
            <div><small>آخرین خرید</small><strong>{invoices[0] ? formatDate(invoices[0].values.date) : "بدون سابقه"}</strong></div>
            <div><small>میانگین مبلغ فاکتور</small><strong>{formatCurrency(invoices.length ? purchased / invoices.length : 0)}</strong></div>
            <div><small>مجموع مرجوعی ثبت‌شده</small><strong>{formatCurrency(returns.reduce((sum, item) => sum + Number(item.values.total || 0), 0))}</strong></div>
            <div><small>وضعیت سفارش‌ها</small><strong>{numberFormatter.format(orders.filter((item) => item.values.status === "دریافت‌شده").length)} دریافت‌شده از {numberFormatter.format(orders.length)}</strong></div>
          </div>
        ) : (
          <div className="supplier-profile-records">
            {(tab === "invoices" ? invoices : tab === "orders" ? orders : tab === "payments" ? payments : returns).length === 0 ? (
              <EmptyTable message="برای این بخش هنوز سابقه‌ای ثبت نشده است." />
            ) : (
              <div className="table-scroll">
                <table className="workspace-table">
                  <thead><tr><th>شماره / شرح</th><th>تاریخ</th><th>مبلغ</th><th>وضعیت</th></tr></thead>
                  <tbody>
                    {(tab === "invoices" ? invoices : tab === "orders" ? orders : tab === "payments" ? payments : returns).map((record) => (
                      <tr key={record.id}>
                        <td>{String(record.values.invoiceNumber ?? record.values.orderNumber ?? record.values.title ?? "—")}</td>
                        <td>{formatDate(record.values.date ?? record.values.orderDate)}</td>
                        <td>{formatCurrency(record.values.total ?? record.values.amount)}</td>
                        <td>{String(record.values.status ?? record.values.type ?? "—")}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

function PageHeading({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        <div className="breadcrumbs">
          <Link href="/dashboard">مدیریت</Link>
          <span>/</span>
          <strong>{title}</strong>
        </div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {action}
    </div>
  );
}

function SectionHeading({
  eyebrow,
  title,
}: {
  eyebrow: string;
  title: string;
}) {
  return (
    <div className="section-heading report-section-heading">
      <div>
        <span className="section-overline">{eyebrow}</span>
        <h2>{title}</h2>
      </div>
    </div>
  );
}

function MetricCard({
  color,
  icon,
  label,
  value,
  note,
}: {
  color: string;
  icon: React.ReactNode;
  label: string;
  value: string;
  note: string;
}) {
  return (
    <article className="summary-card">
      <span className={`summary-icon summary-icon-${color}`}>{icon}</span>
      <span className="summary-label">{label}</span>
      <strong className="summary-currency">{value}</strong>
      <small>{note}</small>
    </article>
  );
}

function EmptyTable({ message }: { message: string }) {
  return <div className="module-empty">{message}</div>;
}

function ErrorBanner({ message }: { message: string }) {
  return (
    <div className="storage-error" role="alert">
      <CircleAlert size={18} />
      <span>{message}</span>
    </div>
  );
}

export function ModuleView({ module }: { module: ModuleDefinition }) {
  const searchParams = useSearchParams();
  const invoiceId =
    module.slug === "invoices" ? searchParams.get("detail") : null;

  if (invoiceId) return <InvoiceDetail id={invoiceId} />;
  if (module.slug === "sales") return <SalesView />;
  if (module.slug === "purchases") return <PurchasesView />;
  if (module.slug === "expiry") return <ExpiryView />;
  if (module.slug === "reports") return <ReportsView />;
  if (module.slug === "notifications") return <NotificationsView />;

  return <RecordsView module={module} />;
}

function RecordsView({ module }: { module: ModuleDefinition }) {
  const { database, isLoading, error, save, remove, clearError } =
    useLocalDatabase();
  const { products } = useProducts();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [advancedFilters, setAdvancedFilters] =
    useState<AdvancedFilterValues>(emptyAdvancedFilters);
  const [activeRecord, setActiveRecord] = useState<LocalRecord | null>(null);
  const [creating, setCreating] = useState(false);
  const [selectedSupplier, setSelectedSupplier] = useState<LocalRecord | null>(null);
  const [selectedCustomer, setSelectedCustomer] = useState<LocalRecord | null>(null);
  const [payingInvoice, setPayingInvoice] = useState<LocalRecord | null>(null);
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentError, setPaymentError] = useState("");
  const [backupMessage, setBackupMessage] = useState("");
  const [restoringBackup, setRestoringBackup] = useState(false);
  const backupInput = useRef<HTMLInputElement>(null);

  const moduleRecords = database[module.collection].filter((record) =>
    recordMatches(module, record),
  );
  const advancedShow: Array<AdvancedFilterKey | "expiry"> =
    module.slug === "invoices"
      ? ["period", "invoiceNumber", "companyName", "party", "supplier", "product", "manufacturer", "category", "productType", "user", "paymentMethod", "invoiceStatus"]
      : module.slug === "finance"
        ? ["period", "companyName", "party", "supplier", "invoiceNumber", "user", "paymentMethod", "invoiceStatus"]
        : module.slug === "notifications"
          ? ["period", "invoiceStatus"]
          : module.slug === "customers" || module.slug === "suppliers"
            ? ["period"]
            : [];
  const partyOptions = [
    ...database.customers.map((record) => String(record.values.name ?? "")),
    ...database.suppliers.map((record) => String(record.values.name ?? "")),
  ].filter(Boolean);
  const userOptions = database.users.map((record) => String(record.values.name ?? "")).filter(Boolean);
  const records = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return moduleRecords
      .filter(
        (record) =>
          filter === "all" ||
          String(record.values[module.filterField ?? ""] ?? "") === filter,
      )
      .filter((record) => {
        const recordDate = record.values.date ?? record.values.orderDate ?? record.createdAt;
        const itemsText = getRecordProductText(record);
        const recordParty = String(record.values.partyName ?? record.values.customerName ?? record.values.supplierName ?? "");
        const companyText = [
          record.values.partyName,
          record.values.customerName,
          record.values.supplierName,
        ].map((value) => String(value ?? "")).join(" ").toLocaleLowerCase();
        const productFiltersActive = advancedFilters.product !== "all" ||
          advancedFilters.manufacturer !== "all" ||
          advancedFilters.category !== "all" ||
          advancedFilters.productType !== "all";
        const matchingProducts = products.filter((product) =>
          (advancedFilters.product === "all" || product.name === advancedFilters.product) &&
          (advancedFilters.supplier === "all" || product.supplier === advancedFilters.supplier) &&
          (advancedFilters.manufacturer === "all" || product.manufacturer === advancedFilters.manufacturer) &&
          (advancedFilters.category === "all" || product.category === advancedFilters.category) &&
          (advancedFilters.productType === "all" || product.dosageForm === advancedFilters.productType),
        );
        const supplierMatches = advancedFilters.supplier === "all" ||
          record.values.supplierName === advancedFilters.supplier ||
          matchingProducts.some((product) => itemsText.includes(product.name.toLocaleLowerCase()));
        return (
          isDateInAdvancedRange(recordDate, advancedFilters) &&
          (!advancedFilters.invoiceNumber ||
            [
              record.values.invoiceNumber,
              record.values.referenceNumber,
              record.values.orderNumber,
            ].some((value) => String(value ?? "").toLocaleLowerCase().includes(advancedFilters.invoiceNumber.toLocaleLowerCase()))) &&
          (!advancedFilters.companyName ||
            companyText.includes(advancedFilters.companyName.trim().toLocaleLowerCase())) &&
          (advancedFilters.party === "all" || recordParty === advancedFilters.party) &&
          supplierMatches &&
          (advancedFilters.invoiceStatus === "all" || record.values.status === advancedFilters.invoiceStatus) &&
          (advancedFilters.paymentMethod === "all" ||
            (record.values.paymentMethod ?? record.values.method) === advancedFilters.paymentMethod) &&
          (advancedFilters.user === "all" || record.values.user === advancedFilters.user) &&
          (!productFiltersActive || (matchingProducts.length > 0 && matchingProducts.some((product) =>
            itemsText.includes(product.id.toLocaleLowerCase()) ||
            itemsText.includes(product.name.toLocaleLowerCase()),
          )))
        );
      })
      .filter((record) => {
        if (!query) return true;
        return module.searchKeys.some((key) =>
          String(record.values[key] ?? "")
            .toLocaleLowerCase()
            .includes(query),
        );
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [advancedFilters, filter, moduleRecords, module, products, search]);

  const income = moduleRecords.reduce((sum, record) => {
    const amount =
      Number(record.values.total ?? record.values.amount) || 0;
    if (
      module.slug === "finance" &&
      ["هزینه", "پرداخت"].includes(String(record.values.type))
    ) {
      return sum - amount;
    }
    return sum + amount;
  }, 0);
  const paid = moduleRecords.reduce(
    (sum, record) =>
      sum + (Number(record.values.paid ?? record.values.amount) || 0),
    0,
  );
  const balance = Math.max(0, income - paid);

  const openNew = () => {
    clearError();
    setCreating(true);
  };

  function handleDelete(record: LocalRecord) {
    const label =
      record.values.name ??
      record.values.invoiceNumber ??
      record.values.orderNumber ??
      record.values.title ??
      module.singular;
    if (!window.confirm(`«${String(label)}» حذف شود؟`)) return;
    remove(module.collection, record.id);
  }

  function handleSave(
    values: Record<string, string | number | boolean>,
    record?: LocalRecord,
  ): boolean {
    const defaults = getDefaultValues(module);
    const result = save(
      module.collection,
      { ...record?.values, ...defaults, ...values },
      record ?? undefined,
    );
    return result !== null;
  }

  function handleExport() {
    downloadCSV(module, records);
  }

  function downloadBackup() {
    try {
      const backup = {
        version: 1,
        exportedAt: new Date().toISOString(),
        products: readProducts(),
        database: readDatabase(),
        inventoryMovements: readInventoryMovements(),
        stocktakes: readStocktakes(),
      };
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(backup, null, 2)], {
          type: "application/json;charset=utf-8",
        }),
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = `pharmacy-backup-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      URL.revokeObjectURL(url);
      setBackupMessage("نسخه پشتیبان با موفقیت دریافت شد.");
    } catch (backupError) {
      setBackupMessage(
        backupError instanceof Error
          ? backupError.message
          : "ساخت نسخه پشتیبان ناموفق بود.",
      );
    }
  }

  async function restoreBackup(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setRestoringBackup(true);
    setBackupMessage("");
    try {
      const parsed: unknown = JSON.parse(await file.text());
      const envelope = z
        .object({
          version: z.literal(1),
          products: z.unknown(),
          database: z.unknown(),
          inventoryMovements: z.unknown(),
          stocktakes: z.unknown(),
        })
        .safeParse(parsed);
      if (!envelope.success) {
        throw new Error("فایل انتخاب‌شده نسخه پشتیبان معتبر سامانه نیست.");
      }

      const nextProducts = validateProducts(envelope.data.products);
      const nextDatabase = validateDatabase(envelope.data.database);
      const nextMovements = validateInventoryMovements(
        envelope.data.inventoryMovements,
      );
      const nextStocktakes = validateStocktakes(envelope.data.stocktakes);
      const previousProducts = readProducts();
      const previousDatabase = readDatabase();
      const previousMovements = readInventoryMovements();
      const previousStocktakes = readStocktakes();
      const written: string[] = [];

      try {
        writeProducts(nextProducts);
        written.push("محصولات");
        writeDatabase(nextDatabase);
        written.push("پایگاه داده");
        writeInventoryMovements(nextMovements);
        written.push("گردش انبار");
        writeStocktakes(nextStocktakes);
        written.push("انبارگردانی");
      } catch (restoreError) {
        const rollbackErrors: string[] = [];
        const restorePrevious = (
          label: string,
          action: () => void,
        ) => {
          if (!written.includes(label)) return;
          try {
            action();
          } catch {
            rollbackErrors.push(label);
          }
        };
        restorePrevious("محصولات", () => writeProducts(previousProducts));
        restorePrevious("پایگاه داده", () => writeDatabase(previousDatabase));
        restorePrevious("گردش انبار", () =>
          writeInventoryMovements(previousMovements),
        );
        restorePrevious("انبارگردانی", () =>
          writeStocktakes(previousStocktakes),
        );
        throw new Error(
          rollbackErrors.length
            ? `${restoreError instanceof Error ? restoreError.message : "بازیابی انجام نشد."} بازگردانی ${rollbackErrors.join("، ")} هم ناموفق بود. داده‌ها را بررسی کنید.`
            : restoreError instanceof Error
              ? restoreError.message
              : "بازیابی نسخه پشتیبان ناموفق بود.",
        );
      }
      setBackupMessage("نسخه پشتیبان با موفقیت بازیابی شد.");
    } catch (restoreError) {
      setBackupMessage(
        restoreError instanceof Error
          ? restoreError.message
          : "خواندن فایل نسخه پشتیبان ناموفق بود.",
      );
    } finally {
      setRestoringBackup(false);
      event.target.value = "";
    }
  }

  function recordInvoicePayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!payingInvoice) return;
    const amount = Number(paymentAmount);
    const total = Number(payingInvoice.values.total) || 0;
    const alreadyPaid = Number(payingInvoice.values.paid) || 0;
    const remaining = Math.max(0, total - alreadyPaid);
    if (!Number.isFinite(amount) || amount <= 0 || amount > remaining) {
      setPaymentError(`مبلغ باید بیشتر از صفر و حداکثر ${formatCurrency(remaining)} باشد.`);
      return;
    }
    const newPaid = alreadyPaid + amount;
    const status = newPaid === total ? "پرداخت‌شده" : "پرداخت ناقص";
    const invoice = save(
      "invoices",
      { ...payingInvoice.values, paid: newPaid, status },
      payingInvoice,
    );
    if (!invoice) return;

    const transaction = save("finance", {
      type: payingInvoice.values.type === "خرید" ? "پرداخت" : "دریافت",
      title: `تسویه فاکتور ${String(payingInvoice.values.invoiceNumber ?? "")}`,
      category: payingInvoice.values.type === "خرید" ? "خرید" : "فروش",
      amount,
      date: new Date().toISOString().slice(0, 10),
      partyName: String(
        payingInvoice.values.partyName ??
          payingInvoice.values.supplierName ??
          payingInvoice.values.customerName ??
          "",
      ),
      method: "انتقال بانکی",
      reference: String(payingInvoice.values.invoiceNumber ?? ""),
      invoiceId: payingInvoice.id,
    });
    if (!transaction) {
      const restored = save(
        "invoices",
        payingInvoice.values,
        invoice,
      );
      setPaymentError(
        restored
          ? "ثبت تراکنش مالی ناموفق بود؛ مبلغ فاکتور به حالت قبل برگشت."
          : "ثبت تراکنش مالی و بازگردانی فاکتور ناموفق بود؛ فاکتور را بررسی کنید.",
      );
      return;
    }
    setPayingInvoice(null);
    setPaymentAmount("");
    setPaymentError("");
  }

  return (
    <div className="page-stack">
      <PageHeading
        description={module.description}
        title={module.title}
        action={
          <div className="module-heading-actions">
            {module.slug === "settings" && (
              <>
                <button className="secondary-button" onClick={downloadBackup} type="button">
                  <Download size={15} /> دریافت پشتیبان
                </button>
                <button className="secondary-button" disabled={restoringBackup} onClick={() => backupInput.current?.click()} type="button">
                  {restoringBackup ? "در حال بازیابی..." : "بازیابی پشتیبان"}
                </button>
                <input
                  accept="application/json,.json"
                  aria-label="انتخاب فایل نسخه پشتیبان"
                  className="visually-hidden"
                  onChange={restoreBackup}
                  ref={backupInput}
                  type="file"
                />
              </>
            )}
            {!module.readOnly && (
              <button className="primary-button" onClick={openNew} type="button">
                <Plus size={16} />
                افزودن {module.singular}
              </button>
            )}
          </div>
        }
      />
      {error && <ErrorBanner message={error} />}
      {backupMessage && (
        <div className={backupMessage.includes("موفقیت") ? "success-banner" : "storage-error"} role={backupMessage.includes("موفقیت") ? "status" : "alert"}>
          {backupMessage}
        </div>
      )}
      <section aria-label={`آمار ${module.title}`} className="summary-grid module-summary">
        <MetricCard
          color="green"
          icon={<FileSpreadsheet size={18} />}
          label="تعداد کل"
          value={isLoading ? "—" : numberFormatter.format(moduleRecords.length)}
          note="رکورد ذخیره‌شده"
        />
        <MetricCard
          color="blue"
          icon={<TrendingUp size={18} />}
          label={module.slug === "finance" ? "مانده خالص" : "مجموع مبالغ"}
          value={isLoading ? "—" : formatCurrency(income)}
          note={module.slug === "finance" ? "درآمد و دریافت منهای هزینه و پرداخت" : "از اطلاعات ثبت‌شده"}
        />
        <MetricCard
          color="violet"
          icon={<Check size={18} />}
          label="پرداخت / دریافت"
          value={isLoading ? "—" : formatCurrency(paid)}
          note="مبلغ پرداخت‌شده یا مبلغ تراکنش"
        />
        <MetricCard
          color="amber"
          icon={<CalendarClock size={18} />}
          label="مانده"
          value={isLoading ? "—" : formatCurrency(balance)}
          note="بر اساس داده‌های محلی"
        />
      </section>
      <section className="content-card data-card">
        <div className="table-toolbar">
          <div className="table-title">
            <h2>{module.slug === "suppliers" ? "فهرست شرکت‌ها" : `فهرست ${module.title}`}</h2>
            <span>{numberFormatter.format(records.length)} مورد</span>
          </div>
          <div className="table-filters">
            <label className="table-search">
              <Search aria-hidden="true" size={16} />
              <input
                onChange={(event) => setSearch(event.target.value)}
                placeholder="جست‌وجو در فهرست..."
                value={search}
              />
            </label>
            {module.filterField && module.filterOptions && (
              <select
                aria-label={`فیلتر ${module.title}`}
                className="category-filter"
                onChange={(event) => setFilter(event.target.value)}
                value={filter}
              >
                <option value="all">همه موارد</option>
                {module.filterOptions.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            )}
            {module.columns.length > 0 && (
              <button
                aria-label="دریافت خروجی CSV"
                className="icon-button export-button"
                onClick={handleExport}
                title="دریافت خروجی CSV"
                type="button"
              >
                <Download size={16} />
              </button>
            )}
          </div>
        </div>
        {module.slug === "invoices" && (
          <section aria-label="جستجوی پیشرفته فاکتورها" className="invoice-advanced-search">
            <div className="invoice-advanced-search-heading">
              <strong>جستجوی پیشرفته فاکتورها</strong>
              <span>بازه تاریخ، نام شرکت یا مشتری و شماره فاکتور را برای محدودکردن فهرست ترکیب کنید.</span>
            </div>
            <AdvancedFilters
              onChange={setAdvancedFilters}
              parties={partyOptions}
              products={products}
              show={advancedShow}
              statuses={moduleRecords.map((record) => String(record.values.status ?? ""))}
              suppliers={[...database.suppliers.map((record) => String(record.values.name ?? "")), ...products.map((product) => product.supplier)].filter(Boolean)}
              users={userOptions}
              values={advancedFilters}
            />
          </section>
        )}
        {advancedShow.length > 0 && module.slug !== "invoices" && (
          <AdvancedFilters
            onChange={setAdvancedFilters}
            parties={partyOptions}
            products={products}
            show={advancedShow}
            statuses={moduleRecords.map((record) => String(record.values.status ?? ""))}
            suppliers={[...database.suppliers.map((record) => String(record.values.name ?? "")), ...products.map((product) => product.supplier)].filter(Boolean)}
            users={userOptions}
            values={advancedFilters}
          />
        )}
        <div className="table-scroll">
          <table className="workspace-table">
            <thead>
              <tr>
                {module.columns.map((column) => (
                  <th key={column.key}>{column.label}</th>
                ))}
                {!module.readOnly && (
                  <th>
                    <span className="visually-hidden">عملیات</span>
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {records.map((record) => (
                <tr key={record.id}>
                  {module.columns.map((column) => (
                    <td key={column.key}>
                      {column.key === "updatedAt"
                        ? formatDate(record.updatedAt)
                        : (
                            <RecordValueCell
                              kind={column.kind}
                              value={record.values[column.key]}
                            />
                          )}
                    </td>
                  ))}
                  {!module.readOnly && (
                    <td>
                      <div className="row-actions">
                        {module.slug === "invoices" && (
                          <Link
                            aria-label={`مشاهده جزئیات ${String(record.values.invoiceNumber ?? module.singular)}`}
                            className="row-action-button"
                            href={`/invoices?detail=${encodeURIComponent(record.id)}`}
                            title="جزئیات فاکتور"
                          >
                            <Eye size={15} />
                          </Link>
                        )}
                        {module.slug === "suppliers" && (
                          <button
                            aria-label={`مشاهده پروفایل ${String(record.values.name ?? module.singular)}`}
                            className="row-action-button"
                            onClick={() => setSelectedSupplier(record)}
                            title="مشاهده پروفایل شرکت"
                            type="button"
                          >
                            <Eye size={15} />
                          </button>
                        )}
                        {module.slug === "customers" && (
                          <button
                            aria-label={`مشاهده پروفایل ${String(record.values.name ?? module.singular)}`}
                            className="row-action-button"
                            onClick={() => setSelectedCustomer(record)}
                            title="مشاهده سوابق مشتری"
                            type="button"
                          >
                            <Eye size={15} />
                          </button>
                        )}
                        {module.slug === "invoices" &&
                          Number(record.values.total || 0) >
                            Number(record.values.paid || 0) &&
                          record.values.status !== "لغوشده" && (
                            <button
                              aria-label={`ثبت پرداخت فاکتور ${String(record.values.invoiceNumber ?? "")}`}
                              className="row-action-button"
                              onClick={() => {
                                setPaymentError("");
                                setPaymentAmount("");
                                setPayingInvoice(record);
                              }}
                              title="ثبت پرداخت"
                              type="button"
                            >
                              <ArrowDownLeft size={15} />
                            </button>
                          )}
                        <button
                          aria-label={`ویرایش ${module.singular}`}
                          className="row-action-button"
                          onClick={() => {
                            clearError();
                            setActiveRecord(record);
                          }}
                          type="button"
                        >
                          <Edit3 size={15} />
                        </button>
                        <button
                          aria-label={`حذف ${module.singular}`}
                          className="row-action-button is-danger"
                          onClick={() => handleDelete(record)}
                          type="button"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          {!isLoading && records.length === 0 && (
            <div className="module-empty-state">
              <span>
                <PackageOpen size={22} />
              </span>
              <strong>
                {search || filter !== "all"
                  ? "موردی پیدا نشد"
                  : `هنوز ${module.singular} ثبت نشده است`}
              </strong>
              <small>
                {search || filter !== "all"
                  ? "جست‌وجو یا فیلتر را تغییر دهید."
                  : "برای شروع، اولین مورد را ثبت کنید."}
              </small>
              {!module.readOnly && !search && filter === "all" && (
                <button className="primary-button" onClick={openNew} type="button">
                  <Plus size={16} />
                  افزودن {module.singular}
                </button>
              )}
            </div>
          )}
          {isLoading && <div className="table-loading">در حال خواندن اطلاعات...</div>}
        </div>
      </section>
      <p className="local-data-caption">
        این بخش به‌صورت محلی در مرورگر ذخیره می‌شود. برای ورود اطلاعات واقعی، فایل CSV را دریافت کنید.
      </p>
      {(creating || activeRecord) && (
        <RecordForm
          defaultValues={getDefaultValues(module)}
          existingRecords={moduleRecords}
          key={activeRecord?.id ?? `${module.slug}-new`}
          module={module}
          onClose={() => {
            setCreating(false);
            setActiveRecord(null);
          }}
          onSave={handleSave}
          record={activeRecord ?? undefined}
        />
      )}
      {selectedSupplier && (
        <SupplierProfile
          database={database}
          onClose={() => setSelectedSupplier(null)}
          supplier={selectedSupplier}
        />
      )}
      {selectedCustomer && (
        <CustomerProfile
          customer={selectedCustomer}
          database={database}
          onClose={() => setSelectedCustomer(null)}
        />
      )}
      {payingInvoice && (
        <div className="dialog-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setPayingInvoice(null);
        }}>
          <section aria-labelledby="invoice-payment-title" aria-modal="true" className="product-dialog invoice-payment-dialog" role="dialog">
            <header className="dialog-header">
              <div>
                <h2 id="invoice-payment-title">ثبت پرداخت فاکتور</h2>
                <p>فاکتور {String(payingInvoice.values.invoiceNumber ?? "—")} · مانده {formatCurrency(Math.max(0, Number(payingInvoice.values.total || 0) - Number(payingInvoice.values.paid || 0)))}</p>
              </div>
              <button aria-label="بستن پنجره" className="icon-button" onClick={() => setPayingInvoice(null)} type="button"><X size={18} /></button>
            </header>
            <form className="product-form" onSubmit={recordInvoicePayment}>
              <label className="form-field">
                <span>مبلغ این پرداخت (تومان)</span>
                <input
                  autoFocus
                  max={Math.max(0, Number(payingInvoice.values.total || 0) - Number(payingInvoice.values.paid || 0))}
                  min="1"
                  onChange={(event) => setPaymentAmount(event.target.value)}
                  required
                  type="number"
                  value={paymentAmount}
                />
              </label>
              {paymentError && <p className="form-error" role="alert">{paymentError}</p>}
              <footer className="dialog-footer">
                <button className="secondary-button" onClick={() => setPayingInvoice(null)} type="button">انصراف</button>
                <button className="primary-button" type="submit">ثبت پرداخت <ArrowDownLeft size={15} /></button>
              </footer>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
