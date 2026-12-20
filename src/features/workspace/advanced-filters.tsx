"use client";

import DatePicker from "react-multi-date-picker";
import DateObject from "react-date-object";
import persian from "react-date-object/calendars/persian";
import persian_fa from "react-date-object/locales/persian_fa";
import type { Product } from "../../types/product";

export interface AdvancedFilterValues {
  period: string;
  from: string;
  to: string;
  invoiceNumber: string;
  companyName: string;
  party: string;
  supplier: string;
  manufacturer: string;
  category: string;
  product: string;
  productType: string;
  user: string;
  paymentMethod: string;
  invoiceStatus: string;
  stockStatus: string;
  operationType: string;
  expiryFrom: string;
  expiryTo: string;
}

export type AdvancedFilterKey = keyof AdvancedFilterValues;

export const emptyAdvancedFilters: AdvancedFilterValues = {
  period: "all",
  from: "",
  to: "",
  invoiceNumber: "",
  companyName: "",
  party: "all",
  supplier: "all",
  manufacturer: "all",
  category: "all",
  product: "all",
  productType: "all",
  user: "all",
  paymentMethod: "all",
  invoiceStatus: "all",
  stockStatus: "all",
  operationType: "all",
  expiryFrom: "",
  expiryTo: "",
};

function localDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function toPersianDate(value: string): DateObject | undefined {
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) return undefined;
  const date = new Date(year, month - 1, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) return undefined;
  return new DateObject({ date, calendar: persian, locale: persian_fa });
}

function toStoredDate(value: DateObject | null): string {
  return value ? localDate(value.toDate()) : "";
}

export function getPeriodRange(period: string): { from: string; to: string } {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const from = new Date(today);
  const to = new Date(today);

  switch (period) {
    case "today":
      break;
    case "yesterday":
      from.setDate(from.getDate() - 1);
      to.setDate(to.getDate() - 1);
      break;
    case "week": {
      const dayFromSaturday = (today.getDay() + 1) % 7;
      from.setDate(today.getDate() - dayFromSaturday);
      break;
    }
    case "last-week": {
      const dayFromSaturday = (today.getDay() + 1) % 7;
      to.setDate(today.getDate() - dayFromSaturday - 1);
      from.setDate(to.getDate() - 6);
      break;
    }
    case "month":
      from.setDate(1);
      break;
    case "last-month":
      from.setDate(1);
      from.setMonth(from.getMonth() - 1);
      to.setDate(0);
      break;
    case "quarter":
      from.setMonth(from.getMonth() - 3);
      break;
    case "half-year":
      from.setMonth(from.getMonth() - 6);
      break;
    case "year":
      from.setMonth(0, 1);
      break;
    case "last-year":
      from.setFullYear(from.getFullYear() - 1, 0, 1);
      to.setFullYear(to.getFullYear() - 1, 11, 31);
      break;
    default:
      return { from: "", to: "" };
  }
  return { from: localDate(from), to: localDate(to) };
}

function unique(values: string[]): string[] {
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, "fa"));
}

export function getProductFilterOptions(products: Product[]) {
  return {
    suppliers: unique(products.map((product) => product.supplier)),
    manufacturers: unique(products.map((product) => product.manufacturer)),
    categories: unique(products.map((product) => product.category)),
    productNames: unique(products.map((product) => product.name)),
    productTypes: unique(products.map((product) => product.dosageForm)),
  };
}

export function isDateInAdvancedRange(
  value: unknown,
  filters: Pick<AdvancedFilterValues, "from" | "to">,
): boolean {
  if (!filters.from && !filters.to) return true;
  const date = String(value ?? "").slice(0, 10);
  if (!date) return false;
  return (!filters.from || date >= filters.from) &&
    (!filters.to || date <= filters.to);
}

export function getRecordProductText(record: {
  values: Record<string, string | number | boolean>;
}): string {
  const summary = String(record.values.itemsSummary ?? "");
  const raw = record.values.itemsJson;
  if (typeof raw !== "string") return summary.toLocaleLowerCase();
  try {
    const items: unknown = JSON.parse(raw);
    if (!Array.isArray(items)) return summary.toLocaleLowerCase();
    return items
      .map((item) => {
        if (typeof item !== "object" || item === null) return "";
        const name = "name" in item && typeof item.name === "string" ? item.name : "";
        const productId = "productId" in item && typeof item.productId === "string" ? item.productId : "";
        return `${name} ${productId}`;
      })
      .join(" ")
      .concat(` ${summary}`)
      .toLocaleLowerCase();
  } catch {
    return summary.toLocaleLowerCase();
  }
}

export function AdvancedFilters({
  values,
  onChange,
  products = [],
  suppliers = [],
  parties = [],
  users = [],
  statuses = [],
  includeProductSuppliers = true,
  show = ["period", "invoiceNumber", "party", "supplier", "product", "manufacturer", "category", "productType", "user", "paymentMethod", "invoiceStatus", "stockStatus", "operationType", "expiry"],
}: {
  values: AdvancedFilterValues;
  onChange: (values: AdvancedFilterValues) => void;
  products?: Product[];
  suppliers?: string[];
  parties?: string[];
  users?: string[];
  statuses?: string[];
  includeProductSuppliers?: boolean;
  show?: Array<AdvancedFilterKey | "expiry">;
}) {
  const productOptions = getProductFilterOptions(products);
  const fields: {
    key: AdvancedFilterKey;
    label: string;
    options: string[];
  }[] = [
    { key: "supplier", label: "شرکت پخش", options: unique([
      ...suppliers,
      ...(includeProductSuppliers ? productOptions.suppliers : []),
    ]) },
    { key: "product", label: "دارو / محصول", options: productOptions.productNames },
    { key: "manufacturer", label: "شرکت تولیدکننده", options: productOptions.manufacturers },
    { key: "category", label: "دسته‌بندی", options: productOptions.categories },
    { key: "productType", label: "نوع / شکل محصول", options: productOptions.productTypes },
    { key: "user", label: "کاربر ثبت‌کننده", options: unique(users) },
    { key: "paymentMethod", label: "روش پرداخت", options: ["نقدی", "کارت‌خوان", "انتقال بانکی", "ترکیبی", "اعتباری"] },
    { key: "invoiceStatus", label: "وضعیت فاکتور / پرداخت", options: unique(["پرداخت‌شده", "پرداخت‌نشده", "پرداخت ناقص", "لغوشده", "پیش‌نویس", "ارسال‌شده", "تأییدشده", "در حال ارسال", "دریافت‌شده", "دریافت ناقص", ...statuses]) },
    { key: "stockStatus", label: "وضعیت موجودی", options: ["موجود", "زیر حداقل", "ناموجود"] },
    { key: "operationType", label: "نوع گردش انبار", options: ["ورود", "خروج", "اصلاح موجودی"] },
  ];

  const update = (key: AdvancedFilterKey, value: string) => {
    onChange({
      ...values,
      [key]: value,
      ...(key === "from" || key === "to" ? { period: "custom" } : {}),
    });
  };

  const active = Object.entries(values).some(([key, value]) => {
    if (key === "period") return value !== "all";
    if (key === "invoiceNumber" || key === "companyName") return Boolean(value);
    if (["from", "to", "expiryFrom", "expiryTo"].includes(key)) return Boolean(value);
    return value !== "all";
  });

  const renderDatePicker = (
    key: "from" | "to" | "expiryFrom" | "expiryTo",
    label: string,
    minimum?: string,
    maximum?: string,
  ) => (
    <label className="advanced-filter-field" key={key}>
      <span>{label}</span>
      <DatePicker
        calendar={persian}
        calendarPosition="bottom-right"
        className="green advanced-persian-calendar"
        format="YYYY/MM/DD"
        inputClass="advanced-date-input"
        locale={persian_fa}
        maxDate={maximum ? toPersianDate(maximum) : undefined}
        minDate={minimum ? toPersianDate(minimum) : undefined}
        onChange={(date) => update(key, date ? toStoredDate(date) : "")}
        placeholder="انتخاب تاریخ"
        value={toPersianDate(values[key])}
      />
    </label>
  );

  return (
    <div className="advanced-filters" aria-label="فیلترهای پیشرفته">
      {show.includes("period") && (
        <>
          {renderDatePicker("from", "از تاریخ", undefined, values.to)}
          {renderDatePicker("to", "تا تاریخ", values.from)}
        </>
      )}
      {show.includes("invoiceNumber") && (
        <label className="advanced-filter-field">
          <span>شماره فاکتور</span>
          <input onChange={(event) => update("invoiceNumber", event.target.value)} placeholder="شماره فاکتور یا مرجع..." value={values.invoiceNumber} />
        </label>
      )}
      {show.includes("companyName") && (
        <label className="advanced-filter-field">
          <span>نام شرکت / طرف‌حساب</span>
          <input onChange={(event) => update("companyName", event.target.value)} placeholder="جست‌وجو در نام شرکت..." value={values.companyName} />
        </label>
      )}
      {fields.filter(({ key }) => show.includes(key)).map(({ key, label, options }) => (
        <label className="advanced-filter-field" key={key}>
          <span>{label}</span>
          <select onChange={(event) => update(key, event.target.value)} value={values[key]}>
            <option value="all">همه</option>
            {options.map((option) => <option key={option} value={option}>{option}</option>)}
          </select>
        </label>
      ))}
      {show.includes("party") && (
        <label className="advanced-filter-field">
          <span>مشتری / طرف حساب</span>
          <select onChange={(event) => update("party", event.target.value)} value={values.party}>
            <option value="all">همه طرف‌حساب‌ها</option>
            {unique(parties).map((party) => <option key={party} value={party}>{party}</option>)}
          </select>
        </label>
      )}
      {show.includes("expiry") && (
        <>
          {renderDatePicker("expiryFrom", "انقضا از", undefined, values.expiryTo)}
          {renderDatePicker("expiryTo", "انقضا تا", values.expiryFrom)}
        </>
      )}
      {active && (
        <button className="advanced-filter-reset" onClick={() => onChange(emptyAdvancedFilters)} type="button">
          پاک‌کردن فیلترها
        </button>
      )}
    </div>
  );
}
