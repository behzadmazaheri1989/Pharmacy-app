"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Archive,
  CalendarClock,
  CircleAlert,
  Edit3,
  Layers3,
  PackagePlus,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { useCurrentDay } from "../../hooks/useCurrentDay";
import { useProducts } from "../../hooks/useProducts";
import { type Product } from "../../types/product";
import { ProductForm } from "./product-form";
import { Pagination } from "../../components/ui/pagination";
import {
  AdvancedFilters,
  emptyAdvancedFilters,
  type AdvancedFilterValues,
} from "../workspace/advanced-filters";

const numberFormatter = new Intl.NumberFormat("fa-IR");
const currencyFormatter = new Intl.NumberFormat("fa-IR");

function getStock(product: Product): number {
  return product.batches.reduce((total, batch) => total + batch.quantity, 0);
}

function getNearestExpiry(product: Product): string | undefined {
  return product.batches
    .filter((batch) => batch.quantity > 0 && batch.expiryDate.length > 0)
    .map((batch) => batch.expiryDate)
    .sort()[0];
}

function getExpiryDays(expiryDate: string, todayTime: number): number {
  const expiry = new Date(`${expiryDate}T00:00:00`);
  return Math.ceil((expiry.getTime() - todayTime) / 86_400_000);
}

function formatPersianDate(date: string): string {
  return new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(`${date}T12:00:00`));
}

function formatCurrency(value: number): string {
  return `${currencyFormatter.format(value)} تومان`;
}

function ProductStatus({ product }: { product: Product }) {
  const stock = getStock(product);
  if (!product.isActive) {
    return <span className="status-pill status-inactive">غیرفعال</span>;
  }
  if (stock <= 0)
    return <span className="status-pill status-out">ناموجود</span>;
  if (stock <= product.minStock) {
    return <span className="status-pill status-low">رو به اتمام</span>;
  }
  return <span className="status-pill status-available">موجود</span>;
}

function EmptyState({
  hasFilters,
  onAdd,
}: {
  hasFilters: boolean;
  onAdd: () => void;
}) {
  return (
    <div className="empty-state">
      <span className="empty-state-icon">
        <Archive size={23} />
      </span>
      <h3>{hasFilters ? "محصولی پیدا نشد" : "هنوز محصولی ثبت نشده"}</h3>
      <p>
        {hasFilters
          ? "عبارت جست‌وجو یا فیلتر دسته‌بندی را تغییر دهید."
          : "اولین محصول را اضافه کنید تا فهرست داروخانه شکل بگیرد."}
      </p>
      {!hasFilters && (
        <button className="primary-button" onClick={onAdd} type="button">
          <Plus size={17} />
          افزودن محصول
        </button>
      )}
    </div>
  );
}

export function ProductsView() {
  const { products, isLoading, error, save, remove, clearError } =
    useProducts();
  const [search, setSearch] = useState("");
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [filters, setFilters] =
    useState<AdvancedFilterValues>(emptyAdvancedFilters);
  const [sortBy, setSortBy] = useState("name");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [deletedProduct, setDeletedProduct] = useState<Product | null>(null);
  const todayTime = useCurrentDay();

  const filteredProducts = useMemo(() => {
    const normalizedQuery = search.trim().toLocaleLowerCase();
    return products
      .filter((product) => {
        if (!normalizedQuery) return true;
        return [
          product.name,
          product.genericName,
          product.sku,
          product.barcode,
          product.manufacturer,
        ].some((value) => value.toLocaleLowerCase().includes(normalizedQuery));
      })
      .filter(
        (product) =>
          filters.supplier === "all" || product.supplier === filters.supplier,
      )
      .filter(
        (product) =>
          filters.manufacturer === "all" ||
          product.manufacturer === filters.manufacturer,
      )
      .filter(
        (product) =>
          filters.category === "all" || product.category === filters.category,
      )
      .filter(
        (product) =>
          filters.productType === "all" ||
          product.dosageForm === filters.productType,
      )
      .filter((product) => {
        const stock = getStock(product);
        if (filters.stockStatus === "ناموجود" && stock > 0) return false;
        if (
          filters.stockStatus === "زیر حداقل" &&
          (stock <= 0 || stock > product.minStock)
        )
          return false;
        if (filters.stockStatus === "موجود" && stock <= 0) return false;
        if (filters.expiryFrom || filters.expiryTo) {
          return product.batches.some(
            (batch) =>
              batch.expiryDate &&
              (!filters.expiryFrom || batch.expiryDate >= filters.expiryFrom) &&
              (!filters.expiryTo || batch.expiryDate <= filters.expiryTo),
          );
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === "price-asc") return a.salePrice - b.salePrice;
        if (sortBy === "price-desc") return b.salePrice - a.salePrice;
        if (sortBy === "expiry") {
          return (getNearestExpiry(a) ?? "9999").localeCompare(
            getNearestExpiry(b) ?? "9999",
          );
        }
        return a.name.localeCompare(b.name, "fa");
      });
  }, [filters, products, search, sortBy]);

  const activeProducts = products.filter((product) => product.isActive);
  const lowStockCount = activeProducts.filter(
    (product) => getStock(product) <= product.minStock,
  ).length;
  const totalUnits = activeProducts.reduce(
    (total, product) => total + getStock(product),
    0,
  );
  const categoryCount = new Set(
    activeProducts.map((product) => product.category),
  ).size;
  const allCategoryCount = new Set(products.map((product) => product.category))
    .size;
  const pagedProducts = filteredProducts.slice(
    (page - 1) * pageSize,
    page * pageSize,
  );

  function handleRemove(product: Product) {
    const confirmed = window.confirm(
      `محصول «${product.name}» برای همیشه از این مرورگر حذف شود؟`,
    );
    if (!confirmed) return;
    if (remove(product.id)) setDeletedProduct(product);
  }

  function openCreate() {
    clearError();
    setIsCreating(true);
  }

  return (
    <div className="page-stack">
      <div className="page-heading">
        <div>
          <div className="breadcrumbs">
            <span>مدیریت</span>
            <span>/</span>
            <strong>محصولات و داروها</strong>
          </div>
          <h1>محصولات و داروها</h1>
          <p>اطلاعات، قیمت‌گذاری و سری ساخت محصولات داروخانه را مدیریت کنید.</p>
        </div>
        <button
          className="primary-button add-product-button"
          onClick={openCreate}
          type="button"
        >
          <Plus size={17} />
          افزودن محصول
        </button>
      </div>

      {error && (
        <div className="storage-error" role="alert">
          <CircleAlert size={18} />
          <span>{error}</span>
          <button
            aria-label="بستن پیام خطا"
            className="icon-button"
            onClick={clearError}
            type="button"
          >
            ×
          </button>
        </div>
      )}

      <section
        aria-label="خلاصه محصولات"
        className="summary-grid product-summary"
      >
        <article className="summary-card">
          <span className="summary-icon summary-icon-green">
            <Layers3 size={19} />
          </span>
          <span className="summary-label">محصولات فعال</span>
          <strong>
            {isLoading ? "—" : numberFormatter.format(activeProducts.length)}
          </strong>
          <small>در فهرست داروخانه</small>
        </article>
        <article className="summary-card">
          <span className="summary-icon summary-icon-blue">
            <PackagePlus size={19} />
          </span>
          <span className="summary-label">موجودی کل</span>
          <strong>
            {isLoading ? "—" : numberFormatter.format(totalUnits)}
          </strong>
          <small>واحد از سری ساخت‌ها</small>
        </article>
        <article className="summary-card">
          <span className="summary-icon summary-icon-amber">
            <CircleAlert size={19} />
          </span>
          <span className="summary-label">زیر حداقل موجودی</span>
          <strong>
            {isLoading ? "—" : numberFormatter.format(lowStockCount)}
          </strong>
          <small>نیازمند بررسی و سفارش</small>
        </article>
        <article className="summary-card">
          <span className="summary-icon summary-icon-violet">
            <CalendarClock size={19} />
          </span>
          <span className="summary-label">دسته‌بندی‌های فعال</span>
          <strong>
            {isLoading ? "—" : numberFormatter.format(categoryCount)}
          </strong>
          <small>
            از {numberFormatter.format(allCategoryCount)} دسته ثبت‌شده
          </small>
        </article>
      </section>

      <section
        aria-label="فهرست محصولات"
        className="content-card products-card"
      >
        <div className="table-toolbar">
          <div className="table-title">
            <h2>فهرست محصولات</h2>
            <span>{numberFormatter.format(filteredProducts.length)} محصول</span>
          </div>
          <div className="table-filters">
            <label className="table-search">
              <Search aria-hidden="true" size={17} />
              <input
                onChange={(event) => setSearch(event.target.value)}
                placeholder="نام، کد یا بارکد محصول..."
                value={search}
              />
            </label>
            <label className="advanced-filter-field product-sort-filter">
              <span>مرتب‌سازی</span>
              <select
                onChange={(event) => setSortBy(event.target.value)}
                value={sortBy}
              >
                <option value="name">نام محصول</option>
                <option value="price-asc">قیمت: کم به زیاد</option>
                <option value="price-desc">قیمت: زیاد به کم</option>
                <option value="expiry">نزدیک‌ترین انقضا</option>
              </select>
            </label>
          </div>
        </div>
        <AdvancedFilters
          onChange={setFilters}
          products={products}
          show={[
            "supplier",
            "manufacturer",
            "category",
            "productType",
            "stockStatus",
            "expiry",
          ]}
          values={filters}
        />

        {isLoading ? (
          <div className="table-loading" role="status">
            در حال خواندن محصولات ذخیره‌شده...
          </div>
        ) : filteredProducts.length === 0 ? (
          <EmptyState hasFilters={products.length > 0} onAdd={openCreate} />
        ) : (
          <div className="table-scroll">
            <table className="products-table">
              <thead>
                <tr>
                  <th>نام محصول</th>
                  <th>کد محصول</th>
                  <th>دسته‌بندی</th>
                  <th>موجودی</th>
                  <th>قیمت فروش</th>
                  <th>نزدیک‌ترین انقضا</th>
                  <th>وضعیت</th>
                  <th>
                    <span className="visually-hidden">عملیات</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {pagedProducts.map((product) => {
                  const stock = getStock(product);
                  const nearestExpiry = getNearestExpiry(product);
                  const daysToExpiry =
                    nearestExpiry && todayTime !== null
                      ? getExpiryDays(nearestExpiry, todayTime)
                      : null;
                  return (
                    <tr key={product.id}>
                      <td>
                        <div className="product-name-cell">
                          <span className="product-avatar">
                            <span>
                              <PackagePlus size={17} />
                            </span>
                          </span>
                          <span>
                            <strong>{product.name}</strong>
                            <small>
                              {product.genericName ||
                                product.dosageForm ||
                                "بدون توضیحات تکمیلی"}
                            </small>
                          </span>
                        </div>
                      </td>
                      <td dir="ltr">{product.sku}</td>
                      <td>{product.category}</td>
                      <td>
                        <span className="stock-value">
                          {numberFormatter.format(stock)}
                          <small>{product.unit}</small>
                        </span>
                      </td>
                      <td>{formatCurrency(product.salePrice)}</td>
                      <td>
                        {nearestExpiry ? (
                          <span
                            className={`expiry-value${
                              daysToExpiry !== null &&
                              daysToExpiry <= 90 &&
                              daysToExpiry >= 0
                                ? " is-near"
                                : daysToExpiry !== null && daysToExpiry < 0
                                  ? " is-expired"
                                  : ""
                            }`}
                          >
                            {formatPersianDate(nearestExpiry)}
                          </span>
                        ) : (
                          <span className="muted-cell">ثبت نشده</span>
                        )}
                      </td>
                      <td>
                        <ProductStatus product={product} />
                      </td>
                      <td>
                        <div className="row-actions">
                          <Link
                            aria-label={`مشاهده جزئیات ${product.name}`}
                            className="row-action-button"
                            href={`/products?detail=${encodeURIComponent(product.id)}`}
                            title="جزئیات محصول"
                          >
                            <Archive size={16} />
                          </Link>
                          <button
                            aria-label={`ویرایش ${product.name}`}
                            className="row-action-button"
                            onClick={() => {
                              clearError();
                              setEditingProduct(product);
                            }}
                            type="button"
                          >
                            <Edit3 size={16} />
                          </button>
                          <button
                            aria-label={`حذف ${product.name}`}
                            className="row-action-button is-danger"
                            onClick={() => handleRemove(product)}
                            type="button"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {!isLoading && filteredProducts.length > 0 && (
          <Pagination
            onPageChange={setPage}
            onPageSizeChange={(size) => {
              setPageSize(size);
              setPage(1);
            }}
            page={page}
            pageSize={pageSize}
            total={filteredProducts.length}
          />
        )}
      </section>

      {deletedProduct && (
        <div className="undo-toast" role="status">
          <span>«{deletedProduct.name}» حذف شد.</span>
          <button
            onClick={() => {
              save(deletedProduct);
              setDeletedProduct(null);
            }}
            type="button"
          >
            بازگردانی
          </button>
          <button
            aria-label="بستن"
            onClick={() => setDeletedProduct(null)}
            type="button"
          >
            ×
          </button>
        </div>
      )}

      <p className="local-data-caption">
        اطلاعات این نسخه فقط در حافظه همین مرورگر ذخیره می‌شود و بین دستگاه‌ها
        همگام نیست.
      </p>

      {(isCreating || editingProduct) && (
        <ProductForm
          existingProducts={products}
          key={editingProduct?.id ?? "new-product"}
          onClose={() => {
            setIsCreating(false);
            setEditingProduct(null);
          }}
          onSave={save}
          product={editingProduct ?? undefined}
        />
      )}
    </div>
  );
}
