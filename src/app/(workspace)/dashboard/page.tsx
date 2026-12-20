"use client";

import Link from "next/link";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowLeft,
  ArrowUpLeft,
  Boxes,
  CalendarDays,
  CircleCheck,
  ClipboardList,
  PackagePlus,
  Pill,
  Plus,
  Sparkles,
  ShoppingCart,
  TrendingUp,
  Wallet,
  ArrowUpRight,
} from "lucide-react";
import { useMemo } from "react";
import { useCurrentDay } from "../../../hooks/useCurrentDay";
import { useLocalDatabase } from "../../../hooks/useLocalDatabase";
import { useProducts } from "../../../hooks/useProducts";
import type { Product } from "../../../types/product";
import type { LocalRecord } from "../../../types/local-record";

const numberFormatter = new Intl.NumberFormat("fa-IR");
const currencyFormatter = new Intl.NumberFormat("fa-IR");

function localDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function getStock(product: Product): number {
  return product.batches.reduce((total, batch) => total + batch.quantity, 0);
}

function getDaysUntil(date: string, todayTime: number): number {
  const expiry = new Date(`${date}T00:00:00`);
  return Math.ceil((expiry.getTime() - todayTime) / 86_400_000);
}

function formatCurrency(value: number): string {
  return `${currencyFormatter.format(value)} تومان`;
}

function getTodayLabel(today: Date): string {
  return new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(today);
}

export default function DashboardPage() {
  const { products, isLoading, error } = useProducts();
  const {
    database,
    isLoading: isDatabaseLoading,
    error: databaseError,
  } = useLocalDatabase();
  const activeProducts = products.filter((product) => product.isActive);
  const todayTime = useCurrentDay();
  const today = useMemo(
    () => (todayTime === null ? null : new Date(todayTime)),
    [todayTime],
  );

  const stats = useMemo(() => {
    const totalUnits = activeProducts.reduce(
      (total, product) => total + getStock(product),
      0,
    );
    const inventoryValue = activeProducts.reduce(
      (total, product) =>
        total +
        product.batches.reduce(
          (batchTotal, batch) =>
            batchTotal + batch.quantity * batch.purchasePrice,
          0,
        ),
      0,
    );
    const lowStock = activeProducts.filter(
      (product) => getStock(product) <= product.minStock,
    );
    const expiringBatches = activeProducts.flatMap((product) =>
      product.batches
        .filter(
          (batch) =>
            batch.quantity > 0 &&
            batch.expiryDate &&
            todayTime !== null &&
            getDaysUntil(batch.expiryDate, todayTime) <= 90,
        )
        .map((batch) => ({
          product,
          batch,
          daysUntil: todayTime ? getDaysUntil(batch.expiryDate, todayTime) : 91,
        })),
    );

    const now = today ?? new Date();
    const todayKey = localDateKey(now);
    const monthKey = todayKey.slice(0, 7);
    const sales = database.invoices.filter(
      (invoice) =>
        invoice.values.type === "فروش" && invoice.values.status !== "لغوشده",
    );
    const returns = database.invoices.filter(
      (invoice) =>
        invoice.values.type === "مرجوعی فروش" &&
        String(invoice.values.date ?? "").startsWith(monthKey),
    );
    const purchases = database.invoices.filter(
      (invoice) => invoice.values.type === "خرید",
    );
    const todaySales = sales.filter(
      (invoice) => invoice.values.date === todayKey,
    );
    const monthlySales = sales.filter((invoice) =>
      String(invoice.values.date ?? "").startsWith(monthKey),
    );
    const todayPurchases = purchases.filter(
      (invoice) => invoice.values.date === todayKey,
    );
    const todayReturns = database.invoices.filter(
      (invoice) =>
        invoice.values.type === "مرجوعی فروش" &&
        invoice.values.date === todayKey,
    );
    const monthlyReturns = returns.reduce(
      (sum, invoice) => sum + Number(invoice.values.total || 0),
      0,
    );
    const todayReturnTotal = todayReturns.reduce(
      (sum, invoice) => sum + Number(invoice.values.total || 0),
      0,
    );
    const invoiceDebt = purchases.reduce(
      (total, invoice) =>
        total +
        Math.max(
          0,
          Number(invoice.values.total || 0) - Number(invoice.values.paid || 0),
        ),
      0,
    );
    const standaloneSupplierPayments = database.finance
      .filter(
        (transaction) =>
          transaction.values.type === "پرداخت" &&
          typeof transaction.values.invoiceId !== "string",
      )
      .reduce(
        (total, transaction) =>
          total + (Number(transaction.values.amount) || 0),
        0,
      );
    const unpaidSupplierDebt = Math.max(
      0,
      invoiceDebt - standaloneSupplierPayments,
    );
    const grossProfitResult = monthlySales.reduce(
      (result, invoice) => {
        if (typeof invoice.values.itemsJson !== "string") {
          return { ...result, invalid: true };
        }
        try {
          const items: unknown = JSON.parse(invoice.values.itemsJson);
          if (!Array.isArray(items)) {
            return { ...result, invalid: true };
          }
          const invoiceProfit = items.reduce((sum: number, item: unknown) => {
            if (typeof item !== "object" || item === null) return sum;
            const line = item as Record<string, unknown>;
            const quantity = Number(line.quantity) || 0;
            const salePrice = Number(line.unitPrice) || 0;
            const purchasePrice = Number(line.purchasePrice) || 0;
            return sum + quantity * (salePrice - purchasePrice);
          }, 0);
          return { ...result, total: result.total + invoiceProfit };
        } catch {
          return { ...result, invalid: true };
        }
      },
      { total: 0, invalid: false },
    );
    const returnCostResult = database.invoices
      .filter(
        (invoice) =>
          invoice.values.type === "مرجوعی فروش" &&
          String(invoice.values.date ?? "").startsWith(monthKey),
      )
      .reduce(
        (result, invoice) => {
          if (typeof invoice.values.itemsJson !== "string") {
            return { ...result, invalid: true };
          }
          try {
            const items: unknown = JSON.parse(invoice.values.itemsJson);
            if (!Array.isArray(items)) {
              return { ...result, invalid: true };
            }
            const cost = items.reduce((itemSum: number, item: unknown) => {
              if (typeof item !== "object" || item === null) return itemSum;
              const line = item as Record<string, unknown>;
              return (
                itemSum +
                (Number(line.quantity) || 0) * (Number(line.purchasePrice) || 0)
              );
            }, 0);
            return { ...result, total: result.total + cost };
          } catch {
            return { ...result, invalid: true };
          }
        },
        { total: 0, invalid: false },
      );
    const salesPurchasesByDay = Array.from({ length: 7 }, (_, index) => {
      const date = new Date(now);
      date.setDate(now.getDate() - (6 - index));
      const key = localDateKey(date);
      const daySales = sales
        .filter((invoice) => invoice.values.date === key)
        .reduce((sum, invoice) => sum + Number(invoice.values.total || 0), 0);
      const dayReturns = database.invoices
        .filter(
          (invoice) =>
            invoice.values.type === "مرجوعی فروش" &&
            invoice.values.date === key,
        )
        .reduce((sum, invoice) => sum + Number(invoice.values.total || 0), 0);
      const dayPurchases = purchases
        .filter((invoice) => invoice.values.date === key)
        .reduce((sum, invoice) => sum + Number(invoice.values.total || 0), 0);
      return {
        key,
        label: new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
          weekday: "short",
        }).format(date),
        sales: daySales - dayReturns,
        purchases: dayPurchases,
      };
    });
    const salesForDays = (startOffset: number, endOffset: number) => {
      const keys = new Set(
        Array.from({ length: endOffset - startOffset + 1 }, (_, index) => {
          const date = new Date(now);
          date.setDate(now.getDate() - endOffset + index);
          return localDateKey(date);
        }),
      );
      const sold = sales
        .filter((invoice) => keys.has(String(invoice.values.date ?? "")))
        .reduce((sum, invoice) => sum + Number(invoice.values.total || 0), 0);
      const returned = database.invoices
        .filter(
          (invoice) =>
            invoice.values.type === "مرجوعی فروش" &&
            keys.has(String(invoice.values.date ?? "")),
        )
        .reduce((sum, invoice) => sum + Number(invoice.values.total || 0), 0);
      return Math.max(0, sold - returned);
    };
    const currentWeekSales = salesForDays(0, 6);
    const previousWeekSales = salesForDays(7, 13);
    const weekSalesChange =
      previousWeekSales === 0
        ? currentWeekSales > 0
          ? null
          : 0
        : Math.round(
            ((currentWeekSales - previousWeekSales) / previousWeekSales) * 100,
          );
    const topProducts = monthlySales
      .reduce<{ id: string; name: string; quantity: number; total: number }[]>(
        (result, invoice) => {
          if (typeof invoice.values.itemsJson !== "string") return result;
          try {
            const items: unknown = JSON.parse(invoice.values.itemsJson);
            if (!Array.isArray(items)) return result;
            items.forEach((item: unknown) => {
              if (typeof item !== "object" || item === null) return;
              const line = item as Record<string, unknown>;
              const id = String(line.productId ?? line.name ?? "");
              const name = String(line.name ?? "محصول");
              const quantity = Number(line.quantity) || 0;
              const total = quantity * (Number(line.unitPrice) || 0);
              if (!id || quantity <= 0) return;
              const existing = result.find((entry) => entry.id === id);
              if (existing) {
                existing.quantity += quantity;
                existing.total += total;
              } else {
                result.push({ id, name, quantity, total });
              }
            });
          } catch {
            return result;
          }
          return result;
        },
        [],
      )
      .sort((a, b) => b.quantity - a.quantity)
      .slice(0, 5);

    return {
      totalUnits,
      inventoryValue,
      lowStock,
      expiringBatches,
      todaySales,
      monthlySales,
      todayPurchases,
      sales,
      todaySalesTotal:
        todaySales.reduce(
          (sum, invoice) => sum + Number(invoice.values.total || 0),
          0,
        ) - todayReturnTotal,
      monthlySalesTotal:
        monthlySales.reduce(
          (sum, invoice) => sum + Number(invoice.values.total || 0),
          0,
        ) - monthlyReturns,
      unpaidSupplierDebt,
      grossProfit: grossProfitResult.total - returnCostResult.total,
      grossProfitHasInvalidLines:
        grossProfitResult.invalid || returnCostResult.invalid,
      salesPurchasesByDay,
      currentWeekSales,
      weekSalesChange,
      topProducts,
    };
  }, [activeProducts, database.finance, database.invoices, today, todayTime]);

  const alerts = [
    ...stats.expiringBatches.map(({ product, batch, daysUntil }) => ({
      id: batch.id,
      title: product.name,
      detail:
        daysUntil < 0
          ? `سری ساخت ${batch.lotNumber || "بدون شماره"} منقضی شده`
          : daysUntil === 0
            ? "امروز منقضی می‌شود"
            : `${numberFormatter.format(daysUntil)} روز تا انقضا`,
      critical: daysUntil <= 30,
      icon: CalendarDays,
    })),
    ...stats.lowStock.map((product) => ({
      id: product.id,
      title: product.name,
      detail:
        getStock(product) === 0
          ? "موجودی محصول تمام شده"
          : `موجودی ${numberFormatter.format(getStock(product))} ${product.unit} است`,
      critical: getStock(product) === 0,
      icon: Boxes,
    })),
    ...database.invoices
      .filter(
        (invoice) =>
          invoice.values.type === "خرید" &&
          Number(invoice.values.total || 0) > Number(invoice.values.paid || 0),
      )
      .map((invoice) => ({
        id: `debt-${invoice.id}`,
        title: `بدهی ${String(invoice.values.supplierName ?? invoice.values.partyName ?? "شرکت پخش")}`,
        detail: `${formatCurrency(Number(invoice.values.total || 0) - Number(invoice.values.paid || 0))} مانده فاکتور`,
        critical: false,
        icon: Wallet,
      })),
    ...database.purchaseOrders
      .filter((order) =>
        ["تأییدشده", "در حال ارسال", "دریافت ناقص"].includes(
          String(order.values.status ?? ""),
        ),
      )
      .map((order) => ({
        id: `order-${order.id}`,
        title: `سفارش ${String(order.values.orderNumber ?? "")}`,
        detail: `${String(order.values.supplierName ?? "شرکت پخش")} · ${String(order.values.status ?? "")}`,
        critical: false,
        icon: PackagePlus,
      })),
  ].slice(0, 5);
  const chartMaximum = Math.max(
    1,
    ...stats.salesPurchasesByDay.flatMap((day) => [day.sales, day.purchases]),
  );
  const recentActivities = database.auditLogs.slice(0, 5);

  return (
    <div className="page-stack">
      {(error || databaseError) && (
        <div className="storage-error" role="alert">
          <AlertTriangle size={18} />
          <span>{error || databaseError}</span>
        </div>
      )}
      <section aria-label="خلاصه مدیریتی روز" className="dashboard-hero">
        <div className="dashboard-hero-copy">
          <div className="dashboard-hero-eyebrow">
            <Sparkles size={15} /> مرکز فرمان داروخانه
          </div>
          <div className="breadcrumbs dashboard-hero-breadcrumbs">
            <span>مدیریت</span>
            <span>/</span>
            <strong>داشبورد</strong>
          </div>
          <h1>سلام، روزتون بخیر 👋</h1>
          <p>وضعیت امروز داروخانه را یک‌جا ببینید و سریع‌تر تصمیم بگیرید.</p>
          <div className="dashboard-hero-actions">
            <Link href="/sales">
              <ShoppingCart size={16} /> ثبت فروش <ArrowLeft size={14} />
            </Link>
            <Link href="/reports">
              گزارش کامل <ArrowLeft size={14} />
            </Link>
          </div>
        </div>
        <div className="dashboard-hero-side">
          <span className="dashboard-hero-date">
            <CalendarDays size={16} /> {today ? getTodayLabel(today) : "امروز"}
          </span>
          <div className="dashboard-hero-week">
            <span>فروش ۷ روز اخیر</span>
            <strong>
              {isDatabaseLoading ? "—" : formatCurrency(stats.currentWeekSales)}
            </strong>
            <small
              className={
                stats.weekSalesChange === null || stats.weekSalesChange >= 0
                  ? "is-positive"
                  : "is-negative"
              }
            >
              {stats.weekSalesChange === null ? (
                <Sparkles size={14} />
              ) : stats.weekSalesChange >= 0 ? (
                <ArrowUpRight size={14} />
              ) : (
                <ArrowDownRight size={14} />
              )}
              {stats.weekSalesChange === null
                ? "فروش جدید در این دوره"
                : `${numberFormatter.format(Math.abs(stats.weekSalesChange))}٪ ${stats.weekSalesChange >= 0 ? "رشد" : "کاهش"} نسبت به ۷ روز قبل`}
            </small>
          </div>
          <div className="dashboard-hero-status">
            <span>
              <i className={alerts.length ? "has-alert" : ""} />{" "}
              {numberFormatter.format(alerts.length)} هشدار نیازمند بررسی
            </span>
            <Link href="/notifications">
              مشاهده <ArrowLeft size={13} />
            </Link>
          </div>
        </div>
      </section>

      <section
        aria-label="آمار داروخانه"
        className="summary-grid dashboard-summary dashboard-summary-wide"
      >
        <article className="summary-card">
          <span className="summary-icon summary-icon-green">
            <ShoppingCart size={19} />
          </span>
          <span className="summary-label">فروش امروز</span>
          <strong>
            {isDatabaseLoading ? "—" : formatCurrency(stats.todaySalesTotal)}
          </strong>
          <Link className="summary-link" href="/sales">
            {numberFormatter.format(stats.todaySales.length)} فاکتور{" "}
            <ArrowLeft size={13} />
          </Link>
        </article>
        <article className="summary-card">
          <span className="summary-icon summary-icon-blue">
            <ArrowUpLeft size={19} />
          </span>
          <span className="summary-label">فروش این ماه</span>
          <strong className="summary-currency">
            {isDatabaseLoading ? "—" : formatCurrency(stats.monthlySalesTotal)}
          </strong>
          <small>
            {numberFormatter.format(stats.monthlySales.length)} فاکتور فروش
          </small>
        </article>
        <article className="summary-card">
          <span className="summary-icon summary-icon-violet">
            <PackagePlus size={19} />
          </span>
          <span className="summary-label">خرید امروز</span>
          <strong className="summary-currency">
            {isDatabaseLoading
              ? "—"
              : formatCurrency(
                  stats.todayPurchases.reduce(
                    (sum, invoice) => sum + Number(invoice.values.total || 0),
                    0,
                  ),
                )}
          </strong>
          <small>
            {numberFormatter.format(stats.todayPurchases.length)} فاکتور دریافت
          </small>
        </article>
        <article className="summary-card">
          <span className="summary-icon summary-icon-amber">
            <Boxes size={19} />
          </span>
          <span className="summary-label">ارزش موجودی</span>
          <strong>
            {isLoading ? "—" : formatCurrency(stats.inventoryValue)}
          </strong>
          <small>
            {numberFormatter.format(stats.totalUnits)} واحد در انبار
          </small>
        </article>
        <article className="summary-card">
          <span className="summary-icon summary-icon-green">
            <Pill size={19} />
          </span>
          <span className="summary-label">محصولات فعال</span>
          <strong>
            {isLoading ? "—" : numberFormatter.format(activeProducts.length)}
          </strong>
          <Link className="summary-link" href="/products">
            مشاهده محصولات <ArrowLeft size={13} />
          </Link>
        </article>
        <article className="summary-card">
          <span className="summary-icon summary-icon-amber">
            <AlertTriangle size={19} />
          </span>
          <span className="summary-label">زیر حداقل موجودی</span>
          <strong>
            {isLoading ? "—" : numberFormatter.format(stats.lowStock.length)}
          </strong>
          <small>محصول نیازمند سفارش</small>
        </article>
        <article className="summary-card">
          <span className="summary-icon summary-icon-blue">
            <CalendarDays size={19} />
          </span>
          <span className="summary-label">نزدیک انقضا</span>
          <strong>
            {isLoading
              ? "—"
              : numberFormatter.format(stats.expiringBatches.length)}
          </strong>
          <small>سری ساخت در ۹۰ روز آینده</small>
        </article>
        <article className="summary-card">
          <span className="summary-icon summary-icon-violet">
            <TrendingUp size={19} />
          </span>
          <span className="summary-label">سود ناخالص تخمینی</span>
          <strong className="summary-currency">
            {isDatabaseLoading ? "—" : formatCurrency(stats.grossProfit)}
          </strong>
          <small>
            {stats.grossProfitHasInvalidLines
              ? "اقلام برخی فاکتورها قابل محاسبه نیست"
              : "ماه جاری · پس از کسر بهای مرجوعی‌ها"}
          </small>
        </article>
        <article className="summary-card">
          <span className="summary-icon summary-icon-amber">
            <Wallet size={19} />
          </span>
          <span className="summary-label">بدهی به شرکت‌ها</span>
          <strong className="summary-currency">
            {isDatabaseLoading ? "—" : formatCurrency(stats.unpaidSupplierDebt)}
          </strong>
          <small>مانده فاکتورهای خرید</small>
        </article>
        <article className="summary-card">
          <span className="summary-icon summary-icon-blue">
            <ClipboardList size={19} />
          </span>
          <span className="summary-label">فاکتورهای فروش</span>
          <strong>
            {isDatabaseLoading
              ? "—"
              : numberFormatter.format(stats.sales.length)}
          </strong>
          <small>کل فاکتورهای ثبت‌شده</small>
        </article>
      </section>

      <div className="dashboard-main-grid">
        <section
          aria-labelledby="inventory-chart-title"
          className="content-card chart-card"
        >
          <div className="section-heading">
            <div>
              <span className="section-overline">نمای کلی</span>
              <h2 id="inventory-chart-title">فروش و خرید</h2>
            </div>
            <button className="select-placeholder" disabled type="button">
              ۷ روز اخیر
            </button>
          </div>
          <div
            aria-label="مقایسه فروش و خرید هفت روز اخیر"
            className="dashboard-bar-chart"
            role="img"
          >
            {stats.salesPurchasesByDay.map((day) => (
              <div className="dashboard-bar-day" key={day.key}>
                <div className="dashboard-bar-pair">
                  <i
                    className="dashboard-bar-purchase"
                    style={{
                      height: `${Math.max(3, (day.purchases / chartMaximum) * 100)}%`,
                    }}
                    title={`خرید ${formatCurrency(day.purchases)}`}
                  />
                  <i
                    className="dashboard-bar-sale"
                    style={{
                      height: `${Math.max(3, (day.sales / chartMaximum) * 100)}%`,
                    }}
                    title={`فروش ${formatCurrency(day.sales)}`}
                  />
                </div>
                <small>{day.label}</small>
              </div>
            ))}
          </div>
          <div className="chart-legend">
            <span>
              <i className="legend-sales" /> فروش
            </span>
            <span>
              <i className="legend-purchases" /> خرید
            </span>
            <span className="chart-data-note">۷ روز اخیر · تومان</span>
          </div>
        </section>

        <section
          aria-labelledby="alerts-title"
          className="content-card alerts-card"
        >
          <div className="section-heading">
            <div>
              <span className="section-overline">موجودی و انقضا</span>
              <h2 id="alerts-title">هشدارهای مهم</h2>
            </div>
            <span className="alert-count">
              {numberFormatter.format(alerts.length)}
            </span>
          </div>

          {isLoading || isDatabaseLoading ? (
            <div className="table-loading">در حال بررسی موجودی...</div>
          ) : alerts.length === 0 ? (
            <div className="alerts-empty">
              <CircleCheck size={20} />
              <span>
                <strong>هشداری ثبت نشده</strong>
                <small>
                  موجودی و تاریخ انقضای محصولات در وضعیت مناسبی است.
                </small>
              </span>
            </div>
          ) : (
            <ul className="alert-list">
              {alerts.map((alert) => {
                const Icon = alert.icon;
                return (
                  <li className="alert-item" key={alert.id}>
                    <span
                      className={`alert-icon${alert.critical ? " is-critical" : ""}`}
                    >
                      <Icon size={17} />
                    </span>
                    <span className="alert-copy">
                      <strong>{alert.title}</strong>
                      <small>{alert.detail}</small>
                    </span>
                    <ArrowUpLeft className="alert-arrow" size={15} />
                  </li>
                );
              })}
            </ul>
          )}
          <Link className="card-bottom-link" href="/notifications">
            مشاهده همه هشدارها <ArrowLeft size={14} />
          </Link>
        </section>
      </div>

      <div className="dashboard-bottom-grid">
        <section
          aria-labelledby="activity-title"
          className="content-card activity-card"
        >
          <div className="section-heading">
            <div>
              <span className="section-overline">تازه‌ترین رویدادها</span>
              <h2 id="activity-title">فعالیت‌های اخیر</h2>
            </div>
            <ClipboardList size={19} className="section-heading-icon" />
          </div>
          {recentActivities.length === 0 ? (
            <div className="activity-empty">
              <span className="activity-empty-icon">
                <ClipboardList size={20} />
              </span>
              <p>هنوز فعالیتی ثبت نشده است.</p>
              <small>
                ایجاد و ویرایش رکوردها در این بخش نمایش داده می‌شود.
              </small>
            </div>
          ) : (
            <ul className="dashboard-activity-list">
              {recentActivities.map((activity: LocalRecord) => (
                <li key={activity.id}>
                  <span className="activity-dot" />
                  <span>
                    <strong>
                      {String(activity.values.description ?? "عملیات سامانه")}
                    </strong>
                    <small>
                      {String(activity.values.actor ?? "کاربر")} ·{" "}
                      {String(activity.values.action ?? "")}
                    </small>
                  </span>
                  <time>
                    {new Intl.DateTimeFormat("fa-IR", {
                      hour: "2-digit",
                      minute: "2-digit",
                    }).format(new Date(activity.createdAt))}
                  </time>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section
          aria-labelledby="quick-actions-title"
          className="content-card quick-actions-card"
        >
          <div className="section-heading">
            <div>
              <span className="section-overline">شروع سریع</span>
              <h2 id="quick-actions-title">دسترسی سریع</h2>
            </div>
          </div>
          <Link className="quick-action" href="/products">
            <span className="quick-action-icon">
              <Plus size={19} />
            </span>
            <span>
              <strong>افزودن محصول</strong>
              <small>ثبت اطلاعات و سری ساخت جدید</small>
            </span>
            <ArrowLeft size={16} />
          </Link>
          <Link className="quick-action" href="/sales">
            <span className="quick-action-icon is-blue">
              <ShoppingCart size={19} />
            </span>
            <span>
              <strong>ثبت فروش</strong>
              <small>صدور فاکتور و ثبت پرداخت</small>
            </span>
            <ArrowLeft size={16} />
          </Link>
          <Link className="quick-action" href="/inventory">
            <span className="quick-action-icon is-violet">
              <PackagePlus size={19} />
            </span>
            <span>
              <strong>ورود کالا به انبار</strong>
              <small>ثبت سری ساخت و تاریخ انقضا</small>
            </span>
            <ArrowLeft size={16} />
          </Link>
        </section>

        <section
          aria-labelledby="top-products-title"
          className="content-card top-products-card"
        >
          <div className="section-heading">
            <div>
              <span className="section-overline">
                بر اساس تعداد فروش در ماه جاری
              </span>
              <h2 id="top-products-title">پرفروش‌ترین محصولات</h2>
            </div>
            <span className="top-products-icon">
              <TrendingUp size={18} />
            </span>
          </div>
          {isDatabaseLoading ? (
            <div className="table-loading">در حال محاسبه فروش...</div>
          ) : stats.topProducts.length === 0 ? (
            <div className="activity-empty top-products-empty">
              <span className="activity-empty-icon">
                <Pill size={20} />
              </span>
              <p>فروش محصولی در این ماه ثبت نشده است.</p>
              <small>
                پس از ثبت فاکتور، پرفروش‌ها اینجا نمایش داده می‌شوند.
              </small>
            </div>
          ) : (
            <ol className="top-products-list">
              {stats.topProducts.map((product, index) => {
                const maximum = stats.topProducts[0]?.quantity ?? 1;
                return (
                  <li key={product.id}>
                    <span
                      className={`top-product-rank${index === 0 ? " is-first" : ""}`}
                    >
                      {numberFormatter.format(index + 1)}
                    </span>
                    <div className="top-product-info">
                      <div>
                        <strong>{product.name}</strong>
                        <small>
                          {numberFormatter.format(product.quantity)} واحد ·{" "}
                          {formatCurrency(product.total)}
                        </small>
                      </div>
                      <i>
                        <b
                          style={{
                            width: `${Math.max(7, (product.quantity / maximum) * 100)}%`,
                          }}
                        />
                      </i>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
          <Link className="top-products-link" href="/reports">
            تحلیل فروش محصولات <ArrowLeft size={14} />
          </Link>
        </section>
      </div>

      <div className="dashboard-note">
        <span>نسخه محلی</span>
        <p>
          آمار این صفحه از محصولات، فاکتورها، سفارش‌ها و تراکنش‌های ثبت‌شده در
          همین مرورگر محاسبه می‌شود.
        </p>
        <Link href="/products">
          مدیریت محصولات <ArrowLeft size={13} />
        </Link>
      </div>
    </div>
  );
}
