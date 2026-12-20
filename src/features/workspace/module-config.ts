import type { CollectionName, LocalRecord } from "../../types/local-record";

export type FieldKind = "text" | "number" | "date" | "select" | "textarea";

export interface FieldDefinition {
  key: string;
  label: string;
  kind?: FieldKind;
  required?: boolean;
  options?: string[];
  placeholder?: string;
  unit?: string;
}

export interface ColumnDefinition {
  key: string;
  label: string;
  kind?: "currency" | "date" | "status" | "boolean";
}

export interface ModuleDefinition {
  slug: string;
  title: string;
  singular: string;
  description: string;
  iconName: string;
  collection: CollectionName;
  searchKeys: string[];
  fields: FieldDefinition[];
  columns: ColumnDefinition[];
  filterField?: string;
  filterOptions?: string[];
  statusField?: string;
  reportType?: "sales" | "purchases" | "finance" | "supplier-performance";
  readOnly?: boolean;
}

const paymentMethods = [
  "نقدی",
  "کارت‌خوان",
  "انتقال بانکی",
  "ترکیبی",
  "اعتباری",
];
const paymentStatuses = ["پرداخت‌شده", "پرداخت‌نشده", "پرداخت ناقص", "لغوشده"];

export const moduleDefinitions: ModuleDefinition[] = [
  {
    slug: "sales",
    title: "فروش",
    singular: "فاکتور فروش",
    description:
      "ثبت و پیگیری فروش‌ها، روش پرداخت و مانده فاکتور. موجودی سری ساخت از بخش انبار به‌روزرسانی می‌شود.",
    iconName: "ShoppingCart",
    collection: "invoices",
    searchKeys: ["invoiceNumber", "customerName", "itemsSummary", "status"],
    filterField: "status",
    filterOptions: paymentStatuses,
    statusField: "status",
    fields: [
      { key: "invoiceNumber", label: "شماره فاکتور", required: true },
      { key: "date", label: "تاریخ", kind: "date", required: true },
      { key: "customerName", label: "نام مشتری" },
      {
        key: "paymentMethod",
        label: "روش پرداخت",
        kind: "select",
        options: paymentMethods,
      },
      { key: "itemsSummary", label: "اقلام فاکتور", kind: "textarea", required: true },
      { key: "subtotal", label: "مبلغ کالاها", kind: "number", unit: "تومان" },
      { key: "discount", label: "تخفیف", kind: "number", unit: "تومان" },
      { key: "tax", label: "مالیات", kind: "number", unit: "تومان" },
      { key: "total", label: "مبلغ کل", kind: "number", required: true, unit: "تومان" },
      { key: "paid", label: "مبلغ پرداخت‌شده", kind: "number", unit: "تومان" },
      {
        key: "status",
        label: "وضعیت پرداخت",
        kind: "select",
        options: paymentStatuses,
      },
      { key: "user", label: "کاربر ثبت‌کننده" },
      { key: "notes", label: "توضیحات", kind: "textarea" },
    ],
    columns: [
      { key: "invoiceNumber", label: "شماره فاکتور" },
      { key: "date", label: "تاریخ", kind: "date" },
      { key: "customerName", label: "مشتری" },
      { key: "total", label: "مبلغ کل", kind: "currency" },
      { key: "paid", label: "پرداخت‌شده", kind: "currency" },
      { key: "status", label: "وضعیت", kind: "status" },
    ],
    reportType: "sales",
  },
  {
    slug: "purchases",
    title: "خرید و سفارش‌ها",
    singular: "سفارش خرید",
    description:
      "مدیریت سفارش‌های شرکت‌های پخش، موعد تحویل و وضعیت دریافت کالا.",
    iconName: "ShoppingBag",
    collection: "purchaseOrders",
    searchKeys: ["orderNumber", "supplierName", "itemsSummary", "status"],
    filterField: "status",
    filterOptions: [
      "پیش‌نویس",
      "منتظر تأیید",
      "ارسال‌شده",
      "تأییدشده",
      "در حال ارسال",
      "دریافت‌شده",
      "دریافت ناقص",
      "لغوشده",
    ],
    statusField: "status",
    fields: [
      { key: "orderNumber", label: "شماره سفارش", required: true },
      { key: "orderDate", label: "تاریخ سفارش", kind: "date", required: true },
      { key: "supplierName", label: "شرکت تأمین‌کننده", required: true },
      { key: "itemsSummary", label: "اقلام و تعداد درخواستی", kind: "textarea", required: true },
      { key: "total", label: "مبلغ سفارش", kind: "number", unit: "تومان" },
      { key: "expectedDate", label: "تاریخ تحویل مورد انتظار", kind: "date" },
      {
        key: "status",
        label: "وضعیت سفارش",
        kind: "select",
        options: [
          "پیش‌نویس",
          "منتظر تأیید",
          "ارسال‌شده",
          "تأییدشده",
          "در حال ارسال",
          "دریافت‌شده",
          "دریافت ناقص",
          "لغوشده",
        ],
      },
      { key: "notes", label: "توضیحات", kind: "textarea" },
    ],
    columns: [
      { key: "orderNumber", label: "شماره سفارش" },
      { key: "orderDate", label: "تاریخ", kind: "date" },
      { key: "supplierName", label: "شرکت پخش" },
      { key: "total", label: "مبلغ", kind: "currency" },
      { key: "expectedDate", label: "تحویل مورد انتظار", kind: "date" },
      { key: "status", label: "وضعیت", kind: "status" },
    ],
    reportType: "purchases",
  },
  {
    slug: "suppliers",
    title: "شرکت‌های پخش",
    singular: "شرکت",
    description:
      "اطلاعات تماس، نماینده و سوابق همکاری با شرکت‌های داروسازی و پخش.",
    iconName: "Truck",
    collection: "suppliers",
    searchKeys: ["name", "brandName", "nationalId", "phone", "contactPerson"],
    fields: [
      { key: "name", label: "نام شرکت", required: true },
      { key: "brandName", label: "نام تجاری" },
      { key: "nationalId", label: "شناسه ملی" },
      { key: "economicId", label: "شماره اقتصادی" },
      { key: "phone", label: "شماره تماس" },
      { key: "email", label: "ایمیل" },
      { key: "contactPerson", label: "نماینده فروش" },
      { key: "address", label: "نشانی", kind: "textarea" },
      { key: "bankAccount", label: "اطلاعات حساب بانکی" },
      { key: "notes", label: "توضیحات", kind: "textarea" },
    ],
    columns: [
      { key: "name", label: "نام شرکت" },
      { key: "contactPerson", label: "نماینده" },
      { key: "phone", label: "شماره تماس" },
      { key: "email", label: "ایمیل" },
      { key: "nationalId", label: "شناسه ملی" },
    ],
  },
  {
    slug: "invoices",
    title: "فاکتورها",
    singular: "فاکتور",
    description:
      "فهرست یکپارچه فاکتورهای خرید و فروش و وضعیت پرداخت آن‌ها.",
    iconName: "FileText",
    collection: "invoices",
    searchKeys: ["invoiceNumber", "customerName", "supplierName", "itemsSummary"],
    filterField: "type",
    filterOptions: ["فروش", "خرید"],
    fields: [
      { key: "type", label: "نوع فاکتور", kind: "select", options: ["فروش", "خرید"], required: true },
      { key: "invoiceNumber", label: "شماره داخلی فاکتور", required: true },
      { key: "referenceNumber", label: "شماره فاکتور مرجع" },
      { key: "date", label: "تاریخ فاکتور", kind: "date", required: true },
      { key: "partyName", label: "مشتری / شرکت پخش", required: true },
      { key: "itemsSummary", label: "اقلام فاکتور", kind: "textarea" },
      { key: "subtotal", label: "مبلغ کالاها", kind: "number", unit: "تومان" },
      { key: "discount", label: "تخفیف", kind: "number", unit: "تومان" },
      { key: "tax", label: "مالیات", kind: "number", unit: "تومان" },
      { key: "shipping", label: "هزینه حمل", kind: "number", unit: "تومان" },
      { key: "total", label: "مبلغ نهایی", kind: "number", required: true, unit: "تومان" },
      { key: "paid", label: "مبلغ پرداخت‌شده", kind: "number", unit: "تومان" },
      { key: "status", label: "وضعیت پرداخت", kind: "select", options: paymentStatuses },
      { key: "notes", label: "توضیحات", kind: "textarea" },
    ],
    columns: [
      { key: "invoiceNumber", label: "شماره فاکتور" },
      { key: "type", label: "نوع", kind: "status" },
      { key: "date", label: "تاریخ", kind: "date" },
      { key: "partyName", label: "طرف حساب" },
      { key: "total", label: "مبلغ", kind: "currency" },
      { key: "paid", label: "پرداخت‌شده", kind: "currency" },
      { key: "status", label: "وضعیت", kind: "status" },
    ],
  },
  {
    slug: "customers",
    title: "مشتریان",
    singular: "مشتری",
    description: "دفتر مشتریان، راه‌های تماس و وضعیت اعتبار و حساب.",
    iconName: "Users",
    collection: "customers",
    searchKeys: ["name", "phone", "nationalId", "category"],
    fields: [
      { key: "name", label: "نام و نام خانوادگی", required: true },
      { key: "phone", label: "شماره موبایل" },
      { key: "nationalId", label: "کد ملی" },
      { key: "category", label: "دسته‌بندی", kind: "select", options: ["عادی", "سازمانی", "اعتباری"] },
      { key: "creditLimit", label: "سقف اعتبار", kind: "number", unit: "تومان" },
      { key: "balance", label: "مانده حساب", kind: "number", unit: "تومان" },
      { key: "address", label: "نشانی", kind: "textarea" },
      { key: "notes", label: "توضیحات", kind: "textarea" },
    ],
    columns: [
      { key: "name", label: "نام مشتری" },
      { key: "phone", label: "موبایل" },
      { key: "category", label: "نوع مشتری", kind: "status" },
      { key: "creditLimit", label: "سقف اعتبار", kind: "currency" },
      { key: "balance", label: "مانده حساب", kind: "currency" },
    ],
  },
  {
    slug: "finance",
    title: "مالی و حسابداری",
    singular: "تراکنش مالی",
    description:
      "ثبت درآمد و هزینه، دریافت و پرداخت و پیگیری حساب‌های دریافتنی و پرداختنی.",
    iconName: "WalletCards",
    collection: "finance",
    searchKeys: ["title", "category", "partyName", "reference"],
    filterField: "type",
    filterOptions: ["درآمد", "هزینه", "دریافت", "پرداخت"],
    fields: [
      { key: "type", label: "نوع تراکنش", kind: "select", options: ["درآمد", "هزینه", "دریافت", "پرداخت"], required: true },
      { key: "title", label: "شرح تراکنش", required: true },
      { key: "category", label: "دسته‌بندی", kind: "select", options: ["فروش", "خرید", "حقوق", "اجاره", "حمل", "هزینه جاری", "متفرقه"] },
      { key: "amount", label: "مبلغ", kind: "number", required: true, unit: "تومان" },
      { key: "date", label: "تاریخ", kind: "date", required: true },
      { key: "partyName", label: "طرف حساب" },
      { key: "method", label: "روش پرداخت", kind: "select", options: paymentMethods },
      { key: "reference", label: "شماره سند / فاکتور" },
      { key: "dueDate", label: "تاریخ سررسید", kind: "date" },
      { key: "notes", label: "توضیحات", kind: "textarea" },
    ],
    columns: [
      { key: "date", label: "تاریخ", kind: "date" },
      { key: "type", label: "نوع", kind: "status" },
      { key: "title", label: "شرح" },
      { key: "partyName", label: "طرف حساب" },
      { key: "amount", label: "مبلغ", kind: "currency" },
      { key: "method", label: "روش پرداخت" },
    ],
    reportType: "finance",
  },
  {
    slug: "reports",
    title: "گزارش‌ها و تحلیل",
    singular: "گزارش",
    description:
      "گزارش فروش، خرید و عملکرد مالی از اطلاعات ثبت‌شده در همین مرورگر.",
    iconName: "ChartNoAxesCombined",
    collection: "invoices",
    searchKeys: [],
    fields: [],
    columns: [],
    reportType: "sales",
    readOnly: true,
  },
  {
    slug: "expiry",
    title: "تاریخ انقضا",
    singular: "سری ساخت",
    description:
      "پایش سری ساخت‌های منقضی یا نزدیک انقضا و موجودی قابل بررسی.",
    iconName: "CalendarClock",
    collection: "invoices",
    searchKeys: [],
    fields: [],
    columns: [],
    readOnly: true,
  },
  {
    slug: "users",
    title: "کاربران و دسترسی‌ها",
    singular: "کاربر",
    description:
      "مدیریت کاربران محلی، نقش‌ها و وضعیت فعال حساب‌ها.",
    iconName: "UserRound",
    collection: "users",
    searchKeys: ["name", "username", "role", "phone"],
    filterField: "role",
    filterOptions: [
      "مدیر کل",
      "مدیر داروخانه",
      "مسئول انبار",
      "مسئول فروش",
      "مسئول خرید",
      "حسابدار",
      "مشاهده‌گر",
    ],
    fields: [
      { key: "name", label: "نام و نام خانوادگی", required: true },
      { key: "username", label: "نام کاربری", required: true },
      { key: "phone", label: "شماره تماس" },
      { key: "email", label: "ایمیل" },
      { key: "role", label: "نقش", kind: "select", options: ["مدیر کل", "مدیر داروخانه", "مسئول انبار", "مسئول فروش", "مسئول خرید", "حسابدار", "مشاهده‌گر"], required: true },
      { key: "status", label: "وضعیت", kind: "select", options: ["فعال", "غیرفعال"] },
      { key: "permissions", label: "دسترسی‌های اختصاصی", kind: "textarea" },
    ],
    columns: [
      { key: "name", label: "نام کاربر" },
      { key: "username", label: "نام کاربری" },
      { key: "phone", label: "شماره تماس" },
      { key: "role", label: "نقش", kind: "status" },
      { key: "status", label: "وضعیت", kind: "status" },
    ],
    statusField: "status",
  },
  {
    slug: "notifications",
    title: "اعلان‌ها و هشدارها",
    singular: "اعلان",
    description:
      "مرکز اعلان برای کمبود موجودی، انقضا، بدهی و کارهای نیازمند پیگیری.",
    iconName: "Bell",
    collection: "notifications",
    searchKeys: ["title", "type", "description"],
    filterField: "priority",
    filterOptions: ["بحرانی", "مهم", "اطلاع‌رسانی"],
    statusField: "status",
    fields: [
      { key: "title", label: "عنوان اعلان", required: true },
      { key: "type", label: "نوع اعلان", kind: "select", options: ["موجودی کم", "انقضا", "انقضای گذشته", "بدهی", "خرید", "مالی", "انبار"] },
      { key: "priority", label: "اولویت", kind: "select", options: ["بحرانی", "مهم", "اطلاع‌رسانی"] },
      { key: "date", label: "تاریخ", kind: "date" },
      { key: "description", label: "شرح", kind: "textarea" },
      { key: "status", label: "وضعیت", kind: "select", options: ["خوانده‌نشده", "خوانده‌شده"] },
    ],
    columns: [
      { key: "title", label: "عنوان" },
      { key: "type", label: "نوع", kind: "status" },
      { key: "date", label: "تاریخ", kind: "date" },
      { key: "priority", label: "اولویت", kind: "status" },
      { key: "status", label: "وضعیت", kind: "status" },
    ],
  },
  {
    slug: "settings",
    title: "تنظیمات سیستم",
    singular: "تنظیم",
    description:
      "اطلاعات داروخانه، واحد پول، مالیات، شماره‌گذاری، هشدارها و تنظیمات چاپ.",
    iconName: "Settings",
    collection: "settings",
    searchKeys: ["name", "value", "category"],
    filterField: "category",
    filterOptions: ["داروخانه", "مالی", "فاکتور", "انبار", "هشدار", "چاپ", "پشتیبان‌گیری"],
    fields: [
      { key: "category", label: "بخش تنظیمات", kind: "select", options: ["داروخانه", "مالی", "فاکتور", "انبار", "هشدار", "چاپ", "پشتیبان‌گیری"] },
      { key: "name", label: "نام تنظیم", required: true },
      { key: "value", label: "مقدار", required: true },
      { key: "description", label: "توضیحات", kind: "textarea" },
    ],
    columns: [
      { key: "category", label: "بخش", kind: "status" },
      { key: "name", label: "تنظیم" },
      { key: "value", label: "مقدار" },
      { key: "updatedAt", label: "آخرین تغییر", kind: "date" },
    ],
  },
  {
    slug: "audit-log",
    title: "تاریخچه فعالیت",
    singular: "رویداد",
    description:
      "ثبت تغییرات انجام‌شده در داده‌های محلی، همراه با نوع عملیات و کاربر.",
    iconName: "BookOpenCheck",
    collection: "auditLogs",
    searchKeys: ["actor", "action", "entity", "description"],
    filterField: "action",
    filterOptions: ["ایجاد", "ویرایش", "حذف"],
    fields: [],
    columns: [
      { key: "date", label: "تاریخ", kind: "date" },
      { key: "time", label: "ساعت" },
      { key: "actor", label: "کاربر" },
      { key: "action", label: "عملیات", kind: "status" },
      { key: "entity", label: "بخش" },
      { key: "description", label: "شرح" },
    ],
    readOnly: true,
  },
];

export function getModuleDefinition(slug: string): ModuleDefinition | undefined {
  return moduleDefinitions.find((module) => module.slug === slug);
}

export function matchesModuleRecord(
  module: ModuleDefinition,
  record: LocalRecord,
): boolean {
  if (module.slug === "sales") return record.values.type === "فروش";
  if (module.slug === "invoices") return true;
  if (module.slug === "purchases") return true;
  return true;
}
