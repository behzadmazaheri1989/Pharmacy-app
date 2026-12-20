"use client";

import Link from "next/link";
import { Printer } from "lucide-react";
import { useProducts } from "../../hooks/useProducts";
import { useCurrentDay } from "../../hooks/useCurrentDay";

const currencyFormatter = new Intl.NumberFormat("fa-IR");
const numberFormatter = new Intl.NumberFormat("fa-IR");

export function ProductDetail({ id }: { id: string }) {
  const { products, isLoading, error } = useProducts();
  const today = useCurrentDay();
  const product = products.find((item) => item.id === id);

  if (isLoading) {
    return <div className="module-empty-state"><strong>در حال بارگذاری محصول...</strong></div>;
  }
  if (error) {
    return <div className="storage-error" role="alert"><strong>{error}</strong></div>;
  }
  if (!product) {
    return (
      <div className="module-empty-state">
        <strong>محصول پیدا نشد</strong>
        <Link className="secondary-button" href="/products">بازگشت به محصولات</Link>
      </div>
    );
  }

  const stock = product.batches.reduce((sum, batch) => sum + batch.quantity, 0);

  return (
    <main className="page-stack">
      <div className="page-heading">
        <div>
          <div className="breadcrumbs">
            <Link href="/products">محصولات و داروها</Link>
            <span>/</span>
            <strong>جزئیات محصول</strong>
          </div>
          <h1>{product.name}</h1>
          <p>{product.genericName || product.category} · کد {product.sku}</p>
        </div>
        <button className="primary-button no-print" onClick={() => window.print()} type="button">
          <Printer size={16} />
          چاپ کارت محصول
        </button>
      </div>

      <section className="summary-grid product-summary">
        <article className="summary-card">
          <span className="summary-label">موجودی کل</span>
          <strong>{numberFormatter.format(stock)} {product.unit}</strong>
        </article>
        <article className="summary-card">
          <span className="summary-label">قیمت فروش</span>
          <strong>{currencyFormatter.format(product.salePrice)} تومان</strong>
        </article>
        <article className="summary-card">
          <span className="summary-label">حداقل موجودی</span>
          <strong>{numberFormatter.format(product.minStock)} {product.unit}</strong>
        </article>
        <article className="summary-card">
          <span className="summary-label">تعداد سری ساخت</span>
          <strong>{numberFormatter.format(product.batches.length)}</strong>
        </article>
      </section>

      <section className="content-card data-card">
        <div className="table-toolbar">
          <div className="table-title">
            <h2>سری‌های ساخت و اطلاعات قیمت</h2>
            <span>{numberFormatter.format(product.batches.length)} سری</span>
          </div>
        </div>
        <div className="table-scroll">
          <table className="workspace-table">
            <thead>
              <tr>
                <th>شماره سری</th>
                <th>تاریخ تولید</th>
                <th>تاریخ انقضا</th>
                <th>موجودی</th>
                <th>قیمت خرید</th>
                <th>محل نگهداری</th>
              </tr>
            </thead>
            <tbody>
              {product.batches.map((batch) => {
                const expiry = batch.expiryDate
                  ? new Date(`${batch.expiryDate}T00:00:00`).getTime()
                  : null;
                const expired = expiry !== null && today !== null && expiry < today;
                return (
                  <tr key={batch.id}>
                    <td dir="ltr">{batch.lotNumber || "—"}</td>
                    <td>{batch.productionDate || "—"}</td>
                    <td>
                      <span className={expired ? "status-pill status-out" : "status-pill status-available"}>
                        {batch.expiryDate || "ثبت نشده"}
                      </span>
                    </td>
                    <td>{numberFormatter.format(batch.quantity)} {product.unit}</td>
                    <td>{currencyFormatter.format(batch.purchasePrice)} تومان</td>
                    <td>{batch.location || "ثبت نشده"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
