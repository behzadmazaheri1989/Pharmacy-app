"use client";

import Link from "next/link";
import { Printer, RotateCcw } from "lucide-react";
import { useLocalDatabase } from "../../hooks/useLocalDatabase";

const currencyFormatter = new Intl.NumberFormat("fa-IR");

function formatCurrency(value: unknown): string {
  return `${currencyFormatter.format(Number(value) || 0)} تومان`;
}

function formatDate(value: unknown): string {
  if (typeof value !== "string" || !value) return "—";
  const date = new Date(`${value.slice(0, 10)}T12:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(date);
}

export function InvoiceDetail({ id }: { id: string }) {
  const { database, isLoading, error } = useLocalDatabase();
  const invoice = database.invoices.find((record) => record.id === id);

  if (isLoading) {
    return <div className="module-empty-state"><strong>در حال بارگذاری فاکتور...</strong></div>;
  }

  if (error) {
    return <div className="storage-error" role="alert"><strong>{error}</strong></div>;
  }

  if (!invoice) {
    return (
      <div className="module-empty-state">
        <strong>فاکتور پیدا نشد</strong>
        <Link className="secondary-button" href="/invoices">
          بازگشت به فاکتورها
        </Link>
      </div>
    );
  }

  let items: Array<{ name?: string; quantity?: number; unitPrice?: number }> = [];
  if (typeof invoice.values.itemsJson === "string") {
    try {
      const parsed: unknown = JSON.parse(invoice.values.itemsJson);
      if (Array.isArray(parsed)) items = parsed;
    } catch {
      items = [];
    }
  }

  const party =
    String(invoice.values.partyName ?? invoice.values.customerName ?? invoice.values.supplierName ?? "طرف حساب نامشخص");
  const balance =
    Number(invoice.values.total || 0) -
    Number(invoice.values.paid || 0) -
    Number(invoice.values.returnedAmount || 0);

  return (
    <main className="page-stack invoice-print-page">
      <div className="page-heading no-print">
        <div>
          <div className="breadcrumbs">
            <Link href="/invoices">فاکتورها</Link>
            <span>/</span>
            <strong>جزئیات فاکتور</strong>
          </div>
          <h1>فاکتور {String(invoice.values.invoiceNumber ?? "بدون شماره")}</h1>
          <p>مشاهده اقلام، طرف حساب و وضعیت پرداخت.</p>
        </div>
        <div className="module-heading-actions">
          {invoice.values.type === "فروش" && (
            <Link className="secondary-button" href="/sales">
              <RotateCcw size={15} />
              بازگشت به فروش
            </Link>
          )}
          <button className="primary-button" onClick={() => window.print()} type="button">
            <Printer size={16} />
            چاپ فاکتور
          </button>
        </div>
      </div>

      <section className="content-card invoice-detail-card">
        <header className="invoice-detail-header">
          <div>
            <span>داروخانه‌من</span>
            <strong>فاکتور {String(invoice.values.type ?? "")}</strong>
          </div>
          <div>
            <small>شماره فاکتور</small>
            <strong dir="ltr">{String(invoice.values.invoiceNumber ?? "—")}</strong>
            <small>تاریخ صدور</small>
            <strong>{formatDate(invoice.values.date)}</strong>
          </div>
        </header>

        <div className="invoice-detail-party">
          <span>طرف حساب</span>
          <strong>{party}</strong>
        </div>

        <div className="table-scroll">
          <table className="workspace-table">
            <thead>
              <tr>
                <th>ردیف</th>
                <th>شرح کالا</th>
                <th>تعداد</th>
                <th>قیمت واحد</th>
                <th>جمع</th>
              </tr>
            </thead>
            <tbody>
              {items.length > 0 ? items.map((item, index) => (
                <tr key={`${item.name ?? "item"}-${index}`}>
                  <td>{index + 1}</td>
                  <td>{item.name ?? "کالا"}</td>
                  <td>{Number(item.quantity || 0)}</td>
                  <td>{formatCurrency(item.unitPrice)}</td>
                  <td>{formatCurrency(Number(item.quantity || 0) * Number(item.unitPrice || 0))}</td>
                </tr>
              )) : (
                <tr>
                  <td colSpan={5}>جزئیات اقلام در رکورد موجود نیست.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <footer className="invoice-detail-totals">
          <div><span>جمع کل</span><strong>{formatCurrency(invoice.values.subtotal ?? invoice.values.total)}</strong></div>
          <div><span>تخفیف</span><strong>{formatCurrency(invoice.values.discount)}</strong></div>
          <div><span>مالیات</span><strong>{formatCurrency(invoice.values.tax)}</strong></div>
          <div><span>مبلغ نهایی</span><strong>{formatCurrency(invoice.values.total)}</strong></div>
          <div><span>پرداخت‌شده</span><strong>{formatCurrency(invoice.values.paid)}</strong></div>
          <div className="invoice-balance"><span>مانده</span><strong>{formatCurrency(Math.max(0, balance))}</strong></div>
        </footer>
      </section>
    </main>
  );
}
