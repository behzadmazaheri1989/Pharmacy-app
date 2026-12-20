import {
  readDatabase,
  writeDatabase,
} from "./local-database";
import {
  readProducts,
  writeProducts,
} from "./products-storage";
import {
  readInventoryMovements,
  readStocktakes,
  writeInventoryMovements,
  writeStocktakes,
  type InventoryMovement,
} from "../features/inventory/inventory-storage";
import type { LocalDatabase, LocalRecord } from "../types/local-record";
import type { Product, ProductBatch } from "../types/product";

const SEED_VERSION = "1";
const SEED_KEY = "pharmacy-manager.demo-seed.v1";
const IDS = {
  products: {
    paracetamol: "demo-product-paracetamol",
    amoxicillin: "demo-product-amoxicillin",
    cetirizine: "demo-product-cetirizine",
    vitaminD: "demo-product-vitamin-d",
    saline: "demo-product-saline",
    sunscreen: "demo-product-sunscreen",
    sanitizer: "demo-product-sanitizer",
  },
  batches: {
    paracetamolA: "demo-batch-para-1401",
    paracetamolB: "demo-batch-para-1402",
    amoxicillinA: "demo-batch-amox-7301",
    amoxicillinNear: "demo-batch-amox-7302",
    amoxicillinExpired: "demo-batch-amox-7300",
    cetirizine: "demo-batch-ceti-2201",
    vitaminD: "demo-batch-vitd-5101",
    saline: "demo-batch-saline-8801",
    sunscreen: "demo-batch-sun-3101",
    sanitizer: "demo-batch-sani-4601",
  },
  suppliers: {
    darouPakhsh: "demo-supplier-darou-pakhsh",
    razi: "demo-supplier-razi",
    pars: "demo-supplier-pars",
  },
  customers: {
    sara: "demo-customer-sara",
    reza: "demo-customer-reza",
    clinic: "demo-customer-clinic",
    maryam: "demo-customer-maryam",
  },
  invoices: {
    saleToday: "demo-invoice-sale-today",
    saleYesterday: "demo-invoice-sale-yesterday",
    saleTwoDays: "demo-invoice-sale-two-days",
    saleFourDays: "demo-invoice-sale-four-days",
    saleTenDays: "demo-invoice-sale-ten-days",
    saleTwentyDays: "demo-invoice-sale-twenty-days",
    saleLastMonth: "demo-invoice-sale-last-month",
    purchaseOne: "demo-invoice-purchase-one",
    purchaseTwo: "demo-invoice-purchase-two",
    purchaseThree: "demo-invoice-purchase-three",
  },
  orders: {
    received: "demo-order-received",
    partial: "demo-order-partial",
    inTransit: "demo-order-transit",
  },
} as const;

function dateKey(offsetDays = 0): string {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function dateTime(offsetDays = 0, hour = 10): string {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  date.setHours(hour, 15, 0, 0);
  return date.toISOString();
}

function currentMonthRecentOffset(): number {
  return Math.min(0, 3 - new Date().getDate());
}

function makeRecord(
  id: string,
  offsetDays: number,
  values: LocalRecord["values"],
  hour = 10,
): LocalRecord {
  const timestamp = dateTime(offsetDays, hour);
  return { id, createdAt: timestamp, updatedAt: timestamp, values };
}

function makeBatch(
  id: string,
  lotNumber: string,
  quantity: number,
  expiryOffsetDays: number,
  purchasePrice: number,
  location: string,
  productionOffsetDays = -180,
): ProductBatch {
  return {
    id,
    lotNumber,
    productionDate: dateKey(productionOffsetDays),
    expiryDate: dateKey(expiryOffsetDays),
    quantity,
    purchasePrice,
    location,
  };
}

function makeProduct(
  id: string,
  details: Omit<Product, "id" | "batches" | "createdAt" | "updatedAt" | "isActive">,
  batches: ProductBatch[],
  createdOffsetDays = -210,
): Product {
  const timestamp = dateTime(createdOffsetDays, 9);
  return {
    ...details,
    id,
    batches,
    isActive: true,
    createdAt: timestamp,
    updatedAt: dateTime(-2, 9),
  };
}

const products: Product[] = [
  makeProduct(
    IDS.products.paracetamol,
    {
      name: "قرص استامینوفن ۵۰۰",
      genericName: "استامینوفن",
      sku: "MED-AC-500",
      barcode: "6260001105012",
      category: "داروهای عمومی",
      manufacturer: "داروسازی عبیدی",
      supplier: "داروپخش",
      dosageForm: "قرص",
      strength: "۵۰۰ میلی‌گرم",
      unit: "ورق",
      purchasePrice: 42000,
      salePrice: 55000,
      consumerPrice: 55000,
      taxPercent: 0,
      minStock: 15,
      maxStock: 120,
      reorderPoint: 25,
      notes: "نگهداری در دمای اتاق و دور از رطوبت.",
    },
    [
      makeBatch(IDS.batches.paracetamolA, "1401-AC-24", 40, 260, 42000, "قفسه A-01", -160),
      makeBatch(IDS.batches.paracetamolB, "1402-AC-08", 18, 470, 43500, "قفسه A-01", -95),
    ],
  ),
  makeProduct(
    IDS.products.amoxicillin,
    {
      name: "کپسول آموکسی‌سیلین ۵۰۰",
      genericName: "آموکسی‌سیلین",
      sku: "MED-AM-500",
      barcode: "6260002205017",
      category: "داروهای عمومی",
      manufacturer: "داروسازی جابرابن‌حیان",
      supplier: "داروپخش",
      dosageForm: "کپسول",
      strength: "۵۰۰ میلی‌گرم",
      unit: "جعبه",
      purchasePrice: 128000,
      salePrice: 156000,
      consumerPrice: 156000,
      taxPercent: 0,
      minStock: 10,
      maxStock: 80,
      reorderPoint: 18,
      notes: "فروش مطابق نسخه و ضوابط داروخانه.",
    },
    [
      makeBatch(IDS.batches.amoxicillinA, "7301-AM-25", 16, 300, 128000, "قفسه A-03", -120),
      makeBatch(IDS.batches.amoxicillinNear, "7302-AM-25", 5, 24, 126000, "قفسه A-03", -340),
      makeBatch(IDS.batches.amoxicillinExpired, "7300-AM-24", 2, -8, 119000, "قرنطینه انقضا", -550),
    ],
  ),
  makeProduct(
    IDS.products.cetirizine,
    {
      name: "قرص ستیریزین ۱۰",
      genericName: "ستیریزین",
      sku: "MED-CT-010",
      barcode: "6260003301016",
      category: "داروهای عمومی",
      manufacturer: "داروسازی تهران‌شیمی",
      supplier: "رازی",
      dosageForm: "قرص",
      strength: "۱۰ میلی‌گرم",
      unit: "بسته",
      purchasePrice: 68000,
      salePrice: 85000,
      consumerPrice: 85000,
      taxPercent: 0,
      minStock: 10,
      maxStock: 70,
      reorderPoint: 20,
      notes: "موجودی رو به اتمام؛ در سفارش بعدی بررسی شود.",
    },
    [makeBatch(IDS.batches.cetirizine, "2201-CT-25", 7, 190, 68000, "قفسه A-05", -100)],
  ),
  makeProduct(
    IDS.products.vitaminD,
    {
      name: "قطره ویتامین D3",
      genericName: "کوله‌کلسیفرول",
      sku: "SUP-VD-400",
      barcode: "6260004404009",
      category: "مکمل‌ها",
      manufacturer: "داروسازی دانا",
      supplier: "پارس‌دارو",
      dosageForm: "قطره",
      strength: "۴۰۰ واحد در هر قطره",
      unit: "عدد",
      purchasePrice: 98000,
      salePrice: 128000,
      consumerPrice: 128000,
      taxPercent: 0,
      minStock: 8,
      maxStock: 60,
      reorderPoint: 15,
      notes: "پس از بازشدن طبق بروشور محصول نگهداری شود.",
    },
    [makeBatch(IDS.batches.vitaminD, "5101-VD-25", 44, 390, 98000, "قفسه B-02", -145)],
  ),
  makeProduct(
    IDS.products.saline,
    {
      name: "سرم شست‌وشوی سدیم کلراید",
      genericName: "سدیم کلراید",
      sku: "HYG-NS-500",
      barcode: "6260005505004",
      category: "محصولات بهداشتی",
      manufacturer: "داروسازی ثامن",
      supplier: "رازی",
      dosageForm: "محلول",
      strength: "۵۰۰ میلی‌لیتر",
      unit: "بطری",
      purchasePrice: 52000,
      salePrice: 69000,
      consumerPrice: 69000,
      taxPercent: 0,
      minStock: 12,
      maxStock: 90,
      reorderPoint: 20,
      notes: "بسته‌بندی سالم و درب‌بسته نگهداری شود.",
    },
    [makeBatch(IDS.batches.saline, "8801-NS-25", 19, 330, 52000, "قفسه C-01", -120)],
  ),
  makeProduct(
    IDS.products.sunscreen,
    {
      name: "کرم ضدآفتاب SPF 50",
      genericName: "کرم ضدآفتاب",
      sku: "COS-SPF-050",
      barcode: "6260006605002",
      category: "محصولات آرایشی",
      manufacturer: "لابراتوارهای پارس‌حیان",
      supplier: "پارس‌دارو",
      dosageForm: "کرم",
      strength: "SPF 50 · ۵۰ میلی‌لیتر",
      unit: "عدد",
      purchasePrice: 235000,
      salePrice: 298000,
      consumerPrice: 298000,
      taxPercent: 10,
      minStock: 8,
      maxStock: 45,
      reorderPoint: 14,
      notes: "در محیط خشک و دور از نور مستقیم نگهداری شود.",
    },
    [makeBatch(IDS.batches.sunscreen, "3101-SP-25", 14, 510, 235000, "قفسه D-02", -85)],
  ),
  makeProduct(
    IDS.products.sanitizer,
    {
      name: "محلول ضدعفونی‌کننده دست",
      genericName: "اتانول و مواد نرم‌کننده",
      sku: "HYG-HS-250",
      barcode: "6260007702508",
      category: "محصولات بهداشتی",
      manufacturer: "به‌آوران سلامت",
      supplier: "داروپخش",
      dosageForm: "محلول",
      strength: "۲۵۰ میلی‌لیتر",
      unit: "عدد",
      purchasePrice: 76000,
      salePrice: 99000,
      consumerPrice: 99000,
      taxPercent: 10,
      minStock: 10,
      maxStock: 55,
      reorderPoint: 18,
      notes: "قابل اشتعال؛ دور از گرما و شعله نگهداری شود.",
    },
    [makeBatch(IDS.batches.sanitizer, "4601-HS-25", 9, 280, 76000, "قفسه C-03", -110)],
  ),
];

const saleDefinitions = [
  {
    id: IDS.invoices.saleToday,
    number: "SAL-DEMO-001",
    days: 0,
    customerId: IDS.customers.sara,
    customer: "سارا محمدی",
    method: "کارت‌خوان",
    paidRatio: 1,
    items: [
      { productId: IDS.products.paracetamol, batchId: IDS.batches.paracetamolA, quantity: 2 },
      { productId: IDS.products.vitaminD, batchId: IDS.batches.vitaminD, quantity: 1 },
    ],
  },
  {
    id: IDS.invoices.saleYesterday,
    number: "SAL-DEMO-002",
    days: -1,
    customerId: IDS.customers.reza,
    customer: "رضا کریمی",
    method: "نقدی",
    paidRatio: 1,
    items: [
      { productId: IDS.products.amoxicillin, batchId: IDS.batches.amoxicillinA, quantity: 2 },
      { productId: IDS.products.sanitizer, batchId: IDS.batches.sanitizer, quantity: 1 },
    ],
  },
  {
    id: IDS.invoices.saleTwoDays,
    number: "SAL-DEMO-003",
    days: -2,
    customerId: IDS.customers.maryam,
    customer: "مریم احمدی",
    method: "کارت‌خوان",
    paidRatio: 1,
    items: [
      { productId: IDS.products.cetirizine, batchId: IDS.batches.cetirizine, quantity: 1 },
      { productId: IDS.products.paracetamol, batchId: IDS.batches.paracetamolA, quantity: 1 },
    ],
  },
  {
    id: IDS.invoices.saleFourDays,
    number: "SAL-DEMO-004",
    days: -4,
    customerId: IDS.customers.clinic,
    customer: "درمانگاه مهر",
    method: "اعتباری",
    paidRatio: 0.6,
    items: [
      { productId: IDS.products.saline, batchId: IDS.batches.saline, quantity: 2 },
      { productId: IDS.products.sunscreen, batchId: IDS.batches.sunscreen, quantity: 1 },
    ],
  },
  {
    id: IDS.invoices.saleTenDays,
    number: "SAL-DEMO-005",
    days: -10,
    customerId: IDS.customers.sara,
    customer: "سارا محمدی",
    method: "انتقال بانکی",
    paidRatio: 1,
    items: [
      { productId: IDS.products.vitaminD, batchId: IDS.batches.vitaminD, quantity: 2 },
      { productId: IDS.products.paracetamol, batchId: IDS.batches.paracetamolB, quantity: 2 },
    ],
  },
  {
    id: IDS.invoices.saleTwentyDays,
    number: "SAL-DEMO-006",
    days: -20,
    customerId: IDS.customers.reza,
    customer: "رضا کریمی",
    method: "نقدی",
    paidRatio: 1,
    items: [
      { productId: IDS.products.amoxicillin, batchId: IDS.batches.amoxicillinA, quantity: 1 },
      { productId: IDS.products.sanitizer, batchId: IDS.batches.sanitizer, quantity: 1 },
    ],
  },
  {
    id: IDS.invoices.saleLastMonth,
    number: "SAL-DEMO-007",
    days: -18,
    customerId: IDS.customers.maryam,
    customer: "مریم احمدی",
    method: "کارت‌خوان",
    paidRatio: 1,
    items: [
      { productId: IDS.products.paracetamol, batchId: IDS.batches.paracetamolA, quantity: 3 },
      { productId: IDS.products.saline, batchId: IDS.batches.saline, quantity: 1 },
    ],
  },
];

function createSales(): LocalRecord[] {
  return saleDefinitions.map((sale, index) => {
    const items = sale.items.map((line) => {
      const product = products.find((item) => item.id === line.productId);
      const batch = product?.batches.find((item) => item.id === line.batchId);
      if (!product || !batch) {
        throw new Error("اطلاعات نمونه فروش با محصول یا سری ساخت هماهنگ نیست.");
      }
      return {
        productId: product.id,
        name: product.name,
        quantity: line.quantity,
        unitPrice: product.salePrice,
        purchasePrice: batch.purchasePrice,
        taxPercent: product.taxPercent,
        allocations: [{
          batchId: batch.id,
          lotNumber: batch.lotNumber,
          quantity: line.quantity,
          expiryDate: batch.expiryDate,
        }],
      };
    });
    const subtotal = items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
    const tax = Math.round(items.reduce(
      (sum, item) => sum + item.quantity * item.unitPrice * item.taxPercent / 100,
      0,
    ));
    const discount = index === 2 ? 5000 : 0;
    const total = subtotal + tax - discount;
    const paid = Math.round(total * sale.paidRatio);
    const record = makeRecord(sale.id, sale.days, {
      type: "فروش",
      invoiceNumber: sale.number,
      date: dateKey(sale.days),
      customerId: sale.customerId,
      customerName: sale.customer,
      partyName: sale.customer,
      itemsJson: JSON.stringify(items),
      itemsSummary: items.map((item) => `${item.name} × ${item.quantity}`).join("، "),
      subtotal,
      discount,
      tax,
      total,
      paid,
      paymentMethod: sale.method,
      status: paid >= total ? "پرداخت‌شده" : "پرداخت ناقص",
      user: index % 2 === 0 ? "نگار رضایی" : "علی موسوی",
      notes: sale.paidRatio < 1 ? "مانده طبق توافق مشتری در حساب ثبت شد." : "",
    }, 9 + index);
    return record;
  });
}

const purchaseDefinitions = [
  {
    id: IDS.invoices.purchaseOne,
    number: "PUR-DEMO-001",
    orderId: IDS.orders.received,
    days: -30,
    supplierId: IDS.suppliers.darouPakhsh,
    supplier: "شرکت داروپخش",
    paid: 1900000,
    items: [
      { productId: IDS.products.paracetamol, batchId: IDS.batches.paracetamolA, quantity: 32 },
      { productId: IDS.products.vitaminD, batchId: IDS.batches.vitaminD, quantity: 20 },
    ],
  },
  {
    id: IDS.invoices.purchaseTwo,
    number: "PUR-DEMO-002",
    orderId: IDS.orders.partial,
    days: -16,
    supplierId: IDS.suppliers.razi,
    supplier: "پخش رازی",
    paid: 350000,
    items: [
      { productId: IDS.products.amoxicillin, batchId: IDS.batches.amoxicillinA, quantity: 12 },
      { productId: IDS.products.cetirizine, batchId: IDS.batches.cetirizine, quantity: 8 },
    ],
  },
  {
    id: IDS.invoices.purchaseThree,
    number: "PUR-DEMO-003",
    orderId: IDS.orders.inTransit,
    days: currentMonthRecentOffset(),
    supplierId: IDS.suppliers.pars,
    supplier: "پارس‌دارو",
    paid: 0,
    items: [
      { productId: IDS.products.saline, batchId: IDS.batches.saline, quantity: 15 },
      { productId: IDS.products.sanitizer, batchId: IDS.batches.sanitizer, quantity: 10 },
    ],
  },
];

interface PurchaseSeed {
  record: LocalRecord;
  movementLines: {
    product: Product;
    batch: ProductBatch;
    quantity: number;
  }[];
}

function createPurchases(): PurchaseSeed[] {
  return purchaseDefinitions.map((purchase) => {
    const lines = purchase.items.map((line) => {
      const product = products.find((item) => item.id === line.productId);
      const batch = product?.batches.find((item) => item.id === line.batchId);
      if (!product || !batch) {
        throw new Error("اطلاعات نمونه خرید با محصول یا سری ساخت هماهنگ نیست.");
      }
      return {
        product,
        batch,
        quantity: line.quantity,
        unitPrice: batch.purchasePrice,
      };
    });
    const subtotal = lines.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0);
    const total = subtotal + 85000;
    const record = makeRecord(purchase.id, purchase.days, {
      type: "خرید",
      invoiceNumber: purchase.number,
      internalInvoiceNumber: purchase.number,
      referenceNumber: `SUP-${purchase.number.slice(-3)}`,
      sourceOrderId: purchase.orderId,
      supplierId: purchase.supplierId,
      supplierName: purchase.supplier,
      partyName: purchase.supplier,
      date: dateKey(purchase.days),
      receivedDate: dateKey(purchase.days),
      itemsJson: JSON.stringify(lines.map((line) => ({
        productId: line.product.id,
        name: line.product.name,
        quantity: line.quantity,
        unitPrice: line.unitPrice,
        received: line.quantity,
        batchId: line.batch.id,
      }))),
      itemsSummary: lines.map((line) => `${line.product.name} × ${line.quantity}`).join("، "),
      subtotal,
      discount: 0,
      tax: 0,
      shipping: 85000,
      total,
      paid: purchase.paid,
      status: purchase.paid >= total ? "پرداخت‌شده" : purchase.paid > 0 ? "پرداخت ناقص" : "پرداخت‌نشده",
      paymentMethod: "انتقال بانکی",
      user: "نگار رضایی",
      notes: "",
    });
    return {
      record,
      movementLines: lines.map((line) => ({
        product: line.product,
        batch: line.batch,
        quantity: line.quantity,
      })),
    };
  });
}

function createPurchaseOrders(): LocalRecord[] {
  const receivedDate = -30;
  return [
    makeRecord(IDS.orders.received, receivedDate, {
      orderNumber: "PO-DEMO-001",
      orderDate: dateKey(-35),
      supplierName: "شرکت داروپخش",
      supplierId: IDS.suppliers.darouPakhsh,
      itemsJson: JSON.stringify([
        {
          productId: IDS.products.paracetamol,
          name: "قرص استامینوفن ۵۰۰",
          quantity: 32,
          unitPrice: 42000,
          received: 32,
        },
        {
          productId: IDS.products.vitaminD,
          name: "قطره ویتامین D3",
          quantity: 20,
          unitPrice: 98000,
          received: 20,
        },
      ]),
      itemsSummary: "قرص استامینوفن ۵۰۰ × ۳۲، قطره ویتامین D3 × ۲۰",
      total: 3304000,
      expectedDate: dateKey(-30),
      status: "دریافت‌شده",
      notes: "دریافت کامل و کنترل تاریخ انقضا انجام شد.",
    }),
    makeRecord(IDS.orders.partial, -16, {
      orderNumber: "PO-DEMO-002",
      orderDate: dateKey(-20),
      supplierName: "پخش رازی",
      supplierId: IDS.suppliers.razi,
      itemsJson: JSON.stringify([
        {
          productId: IDS.products.amoxicillin,
          name: "کپسول آموکسی‌سیلین ۵۰۰",
          quantity: 20,
          unitPrice: 128000,
          received: 12,
        },
        {
          productId: IDS.products.cetirizine,
          name: "قرص ستیریزین ۱۰",
          quantity: 8,
          unitPrice: 68000,
          received: 8,
        },
      ]),
      itemsSummary: "کپسول آموکسی‌سیلین ۵۰۰ × ۲۰، قرص ستیریزین ۱۰ × ۸",
      total: 3104000,
      expectedDate: dateKey(-14),
      status: "دریافت ناقص",
      notes: "۸ بسته آموکسی‌سیلین در انتظار ارسال باقی‌مانده است.",
    }),
    makeRecord(IDS.orders.inTransit, currentMonthRecentOffset(), {
      orderNumber: "PO-DEMO-003",
      orderDate: dateKey(currentMonthRecentOffset() - 4),
      supplierName: "پارس‌دارو",
      supplierId: IDS.suppliers.pars,
      itemsJson: JSON.stringify([
        {
          productId: IDS.products.saline,
          name: "سرم شست‌وشوی سدیم کلراید",
          quantity: 24,
          unitPrice: 52000,
          received: 15,
        },
        {
          productId: IDS.products.sanitizer,
          name: "محلول ضدعفونی‌کننده دست",
          quantity: 10,
          unitPrice: 76000,
          received: 10,
        },
      ]),
      itemsSummary: "سرم شست‌وشو × ۲۴، محلول ضدعفونی‌کننده × ۱۰",
      total: 2008000,
      expectedDate: dateKey(2),
      status: "دریافت ناقص",
      notes: "۹ بطری سرم در ارسال بعدی تحویل می‌شود.",
    }),
  ];
}

function createSuppliers(): LocalRecord[] {
  return [
    makeRecord(IDS.suppliers.darouPakhsh, -500, {
      name: "شرکت داروپخش",
      brandName: "داروپخش",
      nationalId: "10101234567",
      economicId: "411111111111",
      phone: "021-88990010",
      email: "sales@daru.example",
      contactPerson: "خانم نادری",
      address: "تهران، خیابان ولیعصر، دفتر منطقه مرکزی",
      bankAccount: "بانک ملت · حساب شرکتی",
      notes: "تأمین‌کننده اصلی داروهای عمومی.",
    }),
    makeRecord(IDS.suppliers.razi, -380, {
      name: "پخش رازی",
      brandName: "رازی",
      nationalId: "10107654321",
      economicId: "411222222222",
      phone: "021-44556620",
      email: "orders@razi.example",
      contactPerson: "آقای بهرامی",
      address: "تهران، جاده مخصوص، مرکز توزیع غرب",
      bankAccount: "بانک تجارت · حساب شرکتی",
      notes: "ارسال منظم اقلام دارویی و بهداشتی.",
    }),
    makeRecord(IDS.suppliers.pars, -270, {
      name: "پارس‌دارو",
      brandName: "پارس‌دارو",
      nationalId: "10109876543",
      economicId: "411333333333",
      phone: "021-22334470",
      email: "info@pars.example",
      contactPerson: "خانم کریمی",
      address: "تهران، شهرک غرب، بلوار فرحزادی",
      bankAccount: "بانک سامان · حساب شرکتی",
      notes: "تأمین‌کننده مکمل‌ها و محصولات بهداشتی.",
    }),
  ];
}

function createCustomers(): LocalRecord[] {
  return [
    makeRecord(IDS.customers.sara, -220, {
      name: "سارا محمدی",
      phone: "09121234567",
      nationalId: "0012345678",
      category: "عادی",
      creditLimit: 0,
      balance: 0,
      address: "تهران، خیابان مطهری",
      notes: "مشتری ثابت داروخانه.",
    }),
    makeRecord(IDS.customers.reza, -180, {
      name: "رضا کریمی",
      phone: "09129876543",
      nationalId: "0023456789",
      category: "عادی",
      creditLimit: 0,
      balance: 0,
      address: "تهران، یوسف‌آباد",
      notes: "",
    }),
    makeRecord(IDS.customers.clinic, -120, {
      name: "درمانگاه مهر",
      phone: "021-88776650",
      nationalId: "10345678901",
      category: "سازمانی",
      creditLimit: 5000000,
      balance: 186320,
      address: "تهران، خیابان شریعتی، درمانگاه مهر",
      notes: "خریدهای اعتباری با تسویه ماهانه.",
    }),
    makeRecord(IDS.customers.maryam, -90, {
      name: "مریم احمدی",
      phone: "09125550122",
      nationalId: "0034567890",
      category: "اعتباری",
      creditLimit: 1500000,
      balance: 0,
      address: "تهران، سهروردی شمالی",
      notes: "اعتبار خرید با تسویه در پایان ماه.",
    }),
  ];
}

function createFinance(purchases: PurchaseSeed[], sales: LocalRecord[]): LocalRecord[] {
  const records = [
    makeRecord("demo-finance-rent", -3, {
      type: "هزینه",
      title: "اجاره ماهانه داروخانه",
      category: "اجاره",
      amount: 28500000,
      date: dateKey(-3),
      partyName: "مالک واحد تجاری",
      method: "انتقال بانکی",
      reference: "RENT-1405-08",
      notes: "اجاره آبان‌ماه.",
    }),
    makeRecord("demo-finance-salary", -2, {
      type: "هزینه",
      title: "حقوق و مزایای کارکنان",
      category: "حقوق",
      amount: 46800000,
      date: dateKey(-2),
      partyName: "پرسنل داروخانه",
      method: "انتقال بانکی",
      reference: "PAY-1405-08",
      notes: "پرداخت علی‌الحساب ماه جاری.",
    }),
    makeRecord("demo-finance-delivery", -6, {
      type: "هزینه",
      title: "هزینه حمل سفارش خرید",
      category: "حمل",
      amount: 420000,
      date: dateKey(-6),
      partyName: "پارس‌دارو",
      method: "نقدی",
      reference: "SHIP-003",
      notes: "",
    }),
    makeRecord("demo-finance-other-income", -4, {
      type: "درآمد",
      title: "درآمد خدمات جانبی",
      category: "متفرقه",
      amount: 750000,
      date: dateKey(-4),
      partyName: "مراجعان",
      method: "کارت‌خوان",
      reference: "INC-OTHER-08",
      notes: "خدمات مجاز جانبی داروخانه.",
    }),
    makeRecord("demo-finance-customer-payment", -1, {
      type: "دریافت",
      title: "وصول بخشی از مانده درمانگاه مهر",
      category: "فروش",
      amount: 250000,
      date: dateKey(-1),
      partyName: "درمانگاه مهر",
      method: "انتقال بانکی",
      reference: "RCV-CLINIC-01",
      notes: "مانده حساب پس از دریافت: ۳۶۴٬۰۰۰ تومان.",
    }),
  ];

  purchases.forEach(({ record }, index) => {
    const paid = Number(record.values.paid) || 0;
    if (paid <= 0) return;
    records.push(makeRecord(`demo-finance-payment-${index + 1}`, -29 + index * 12, {
      type: "پرداخت",
      title: `پرداخت فاکتور خرید ${record.values.invoiceNumber}`,
      category: "خرید",
      amount: paid,
      date: String(record.values.date),
      partyName: String(record.values.supplierName),
      method: "انتقال بانکی",
      reference: String(record.values.invoiceNumber),
      invoiceId: record.id,
      notes: "پرداخت ثبت‌شده بابت فاکتور خرید.",
    }));
  });

  const partialSale = sales.find((invoice) => invoice.values.status === "پرداخت ناقص");
  if (partialSale) {
    records.push(makeRecord("demo-finance-receivable", -3, {
      type: "دریافت",
      title: "پرداخت بخشی از فاکتور فروش اعتباری",
      category: "فروش",
      amount: Number(partialSale.values.paid),
      date: String(partialSale.values.date),
      partyName: String(partialSale.values.customerName),
      method: "کارت‌خوان",
      reference: String(partialSale.values.invoiceNumber),
      invoiceId: partialSale.id,
      notes: "تسویه بخشی از مبلغ فاکتور.",
    }));
  }
  return records;
}

function createNotifications(): LocalRecord[] {
  return [
    makeRecord("demo-notification-expiry", 0, {
      title: "آموکسی‌سیلین نزدیک انقضا",
      type: "انقضا",
      priority: "مهم",
      date: dateKey(0),
      description: "۵ جعبه از سری 7302-AM-25 تا ۲۴ روز دیگر منقضی می‌شود؛ برای فروش یا مرجوعی بررسی شود.",
      status: "خوانده‌نشده",
    }),
    makeRecord("demo-notification-expired", 0, {
      title: "سری ساخت منقضی‌شده در قرنطینه",
      type: "انقضای گذشته",
      priority: "بحرانی",
      date: dateKey(0),
      description: "۲ جعبه از سری 7300-AM-24 منقضی است و نباید برای فروش استفاده شود.",
      status: "خوانده‌نشده",
    }),
    makeRecord("demo-notification-low-stock", 0, {
      title: "موجودی ستیریزین کم است",
      type: "موجودی کم",
      priority: "مهم",
      date: dateKey(0),
      description: "موجودی ۷ بسته است؛ حداقل موجودی ۱۰ بسته تعیین شده است.",
      status: "خوانده‌نشده",
    }),
    makeRecord("demo-notification-debt", 0, {
      title: "مانده فاکتور پخش رازی",
      type: "بدهی",
      priority: "مهم",
      date: dateKey(0),
      description: "بخشی از فاکتور PUR-DEMO-002 هنوز پرداخت نشده است.",
      status: "خوانده‌نشده",
    }),
    makeRecord("demo-notification-order", 0, {
      title: "دریافت سفارش پارس‌دارو را پیگیری کنید",
      type: "خرید",
      priority: "اطلاع‌رسانی",
      date: dateKey(0),
      description: "۹ بطری سرم شست‌وشو از سفارش PO-DEMO-003 در انتظار دریافت است.",
      status: "خوانده‌شده",
    }),
  ];
}

function createSettings(): LocalRecord[] {
  return [
    ["داروخانه", "نام داروخانه", "داروخانه مهر"],
    ["داروخانه", "شماره تماس", "021-88770090"],
    ["داروخانه", "نشانی", "تهران، خیابان شریعتی، پلاک ۲۴۰"],
    ["مالی", "واحد پول", "تومان"],
    ["مالی", "نرخ مالیات پیش‌فرض", "۰٪ برای اقلام دارویی · ۱۰٪ برای اقلام مشمول"],
    ["فاکتور", "پیشوند فاکتور فروش", "SAL"],
    ["فاکتور", "پیشوند فاکتور خرید", "PUR"],
    ["انبار", "روش خروج کالا", "FEFO"],
    ["انبار", "انبار پیش‌فرض", "انبار اصلی"],
    ["هشدار", "هشدار انقضا", "۳۰، ۶۰ و ۹۰ روز پیش از انقضا"],
    ["هشدار", "حداقل موجودی", "بر اساس حداقل موجودی هر محصول"],
    ["چاپ", "اندازه کاغذ فاکتور", "A5"],
    ["پشتیبان‌گیری", "تناوب پیشنهادی", "هفتگی · ذخیره فایل در محل امن"],
  ].map(([category, name, value], index) =>
    makeRecord(`demo-setting-${index + 1}`, -30 + index, {
      category,
      name,
      value,
      description: "مقدار نمونه برای نمایش تنظیمات سامانه؛ قابل ویرایش از همین صفحه.",
    }),
  );
}

function createUsers(): LocalRecord[] {
  return [
    makeRecord("demo-user-manager", -190, {
      name: "نگار رضایی",
      username: "negar.manager",
      phone: "09121002030",
      email: "negar@example.test",
      role: "مدیر داروخانه",
      status: "فعال",
      permissions: "دسترسی به مدیریت محصولات، فروش، خرید و گزارش‌ها",
    }),
    makeRecord("demo-user-inventory", -150, {
      name: "علی موسوی",
      username: "ali.inventory",
      phone: "09122003040",
      email: "ali@example.test",
      role: "مسئول انبار",
      status: "فعال",
      permissions: "مدیریت موجودی، گردش کالا و انبارگردانی",
    }),
    makeRecord("demo-user-accountant", -95, {
      name: "مینا صالحی",
      username: "mina.accounting",
      phone: "09123004050",
      email: "mina@example.test",
      role: "حسابدار",
      status: "فعال",
      permissions: "مشاهده فاکتورها و مدیریت تراکنش‌های مالی",
    }),
    makeRecord("demo-user-cashier", -70, {
      name: "آرمان حیدری",
      username: "arman.sales",
      phone: "09124005060",
      email: "arman@example.test",
      role: "مسئول فروش",
      status: "فعال",
      permissions: "ثبت فروش و مشاهده سوابق مشتریان",
    }),
  ];
}

function createAuditLogs(): LocalRecord[] {
  return [
    [-1, "علی موسوی", "ایجاد", "inventory", "ثبت ورود ۱۵ بطری سرم شست‌وشو"],
    [-2, "نگار رضایی", "ویرایش", "products", "به‌روزرسانی حداقل موجودی ستیریزین"],
    [-3, "مینا صالحی", "ایجاد", "finance", "ثبت پرداخت حقوق کارکنان"],
    [-4, "آرمان حیدری", "ایجاد", "invoices", "ثبت فاکتور فروش SAL-DEMO-004"],
    [-5, "نگار رضایی", "ایجاد", "purchaseOrders", "ثبت سفارش PO-DEMO-003"],
    [-8, "علی موسوی", "ایجاد", "inventory", "تکمیل انبارگردانی دوره‌ای"],
  ].map(([offset, actor, action, entity, description], index) =>
    makeRecord(`demo-audit-${index + 1}`, Number(offset), {
      actor,
      action,
      entity,
      description,
      referenceId: `demo-reference-${index + 1}`,
    }),
  );
}

function createInventoryMovements(
  sales: LocalRecord[],
  purchases: PurchaseSeed[],
): InventoryMovement[] {
  const soldByBatch = new Map<string, number>();
  sales.forEach((invoice) => {
    const items = JSON.parse(String(invoice.values.itemsJson)) as {
      allocations: { batchId: string; lotNumber: string; quantity: number }[];
    }[];
    items.forEach((item) =>
      item.allocations.forEach((allocation) => {
        soldByBatch.set(
          allocation.batchId,
          (soldByBatch.get(allocation.batchId) ?? 0) + allocation.quantity,
        );
      }),
    );
  });
  const receivedByBatch = new Map<string, number>();
  const movements: InventoryMovement[] = [];

  purchases.forEach(({ record, movementLines }) => {
    movementLines.forEach(({ product, batch, quantity }, index) => {
      receivedByBatch.set(
        batch.id,
        (receivedByBatch.get(batch.id) ?? 0) + quantity,
      );
      movements.push({
        id: `demo-movement-receipt-${record.id}-${index}`,
        productId: product.id,
        productName: product.name,
        type: "in",
        quantity,
        createdAt: record.createdAt,
        reason: `دریافت سفارش ${String(record.values.sourceOrderId === IDS.orders.received ? "PO-DEMO-001" : record.values.sourceOrderId === IDS.orders.partial ? "PO-DEMO-002" : "PO-DEMO-003")}`,
        allocations: [{ batchId: batch.id, lotNumber: batch.lotNumber, quantity }],
      });
    });
  });

  products.forEach((product) => {
    product.batches.forEach((batch) => {
      const openingQuantity =
        batch.quantity +
        (soldByBatch.get(batch.id) ?? 0) -
        (receivedByBatch.get(batch.id) ?? 0);
      if (openingQuantity < 0) {
        throw new Error(`موجودی افتتاحیه سری ساخت ${batch.lotNumber} منفی است.`);
      }
      if (openingQuantity > 0) {
        movements.push({
          id: `demo-movement-opening-${batch.id}`,
          productId: product.id,
          productName: product.name,
          type: "adjustment",
          quantity: openingQuantity,
          createdAt: dateTime(-60, 8),
          reason: "موجودی افتتاحیه",
          allocations: [{
            batchId: batch.id,
            lotNumber: batch.lotNumber,
            quantity: openingQuantity,
          }],
        });
      }
    });
  });

  sales.forEach((invoice) => {
    const items = JSON.parse(String(invoice.values.itemsJson)) as {
      productId: string;
      name: string;
      quantity: number;
      allocations: { batchId: string; lotNumber: string; quantity: number }[];
    }[];
    items.forEach((item, index) => {
      movements.push({
        id: `demo-movement-sale-${invoice.id}-${index}`,
        productId: item.productId,
        productName: item.name,
        type: "out",
        quantity: item.quantity,
        createdAt: invoice.createdAt,
        reason: `فروش فاکتور ${String(invoice.values.invoiceNumber)}`,
        allocations: item.allocations,
      });
    });
  });

  return movements.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

function createStocktakes(): ReturnType<typeof readStocktakes> {
  const selected = products.slice(0, 4).flatMap((product) =>
    product.batches
      .filter((batch) => batch.quantity > 0)
      .map((batch) => ({
        productId: product.id,
        productName: product.name,
        batchId: batch.id,
        lotNumber: batch.lotNumber,
        expectedQuantity: batch.quantity,
        countedQuantity: batch.id === IDS.batches.paracetamolA
          ? Math.max(0, batch.quantity - 1)
          : batch.quantity,
      })),
  );
  return [
    {
      id: "demo-stocktake-completed",
      createdAt: dateTime(-8, 8),
      completedAt: dateTime(-8, 13),
      status: "completed",
      counts: selected,
    },
    {
      id: "demo-stocktake-draft",
      createdAt: dateTime(-1, 8),
      status: "draft",
      counts: products.flatMap((product) =>
        product.batches.map((batch) => ({
          productId: product.id,
          productName: product.name,
          batchId: batch.id,
          lotNumber: batch.lotNumber,
          expectedQuantity: batch.quantity,
          countedQuantity: batch.quantity,
        })),
      ),
    },
  ];
}

function mergeById<T extends { id: string }>(existing: T[], seeded: T[]): T[] {
  const ids = new Set(existing.map((item) => item.id));
  return [...existing, ...seeded.filter((item) => !ids.has(item.id))];
}

function mergeDatabase(existing: LocalDatabase, seeded: LocalDatabase): LocalDatabase {
  return {
    invoices: mergeById(existing.invoices, seeded.invoices),
    suppliers: mergeById(existing.suppliers, seeded.suppliers),
    customers: mergeById(existing.customers, seeded.customers),
    finance: mergeById(existing.finance, seeded.finance),
    purchaseOrders: mergeById(existing.purchaseOrders, seeded.purchaseOrders),
    users: mergeById(existing.users, seeded.users),
    notifications: mergeById(existing.notifications, seeded.notifications),
    settings: mergeById(existing.settings, seeded.settings),
    auditLogs: mergeById(existing.auditLogs, seeded.auditLogs),
  };
}

function createSeedDatabase(
  purchases: PurchaseSeed[],
  sales: LocalRecord[],
): LocalDatabase {
  const purchaseRecords = purchases.map(({ record }) => record);
  return {
    invoices: [...sales, ...purchaseRecords],
    suppliers: createSuppliers(),
    customers: createCustomers(),
    finance: createFinance(purchases, sales),
    purchaseOrders: createPurchaseOrders(),
    users: createUsers(),
    notifications: createNotifications(),
    settings: createSettings(),
    auditLogs: createAuditLogs(),
  };
}

export function initializeDemoData(): void {
  if (typeof window === "undefined") return;
  if (window.localStorage.getItem(SEED_KEY) === SEED_VERSION) return;

  const before = {
    products: readProducts(),
    database: readDatabase(),
    movements: readInventoryMovements(),
    stocktakes: readStocktakes(),
  };
  const sales = createSales();
  const purchases = createPurchases();
  const movementSeeds = createInventoryMovements(sales, purchases);
  const stocktakeSeeds = createStocktakes();
  const database = mergeDatabase(
    before.database,
    createSeedDatabase(purchases, sales),
  );
  const mergedProducts = mergeById(before.products, products);
  const mergedMovements = mergeById(before.movements, movementSeeds);
  const mergedStocktakes = mergeById(before.stocktakes, stocktakeSeeds);

  writeProducts(mergedProducts);
  writeDatabase(database);
  writeInventoryMovements(mergedMovements);
  writeStocktakes(mergedStocktakes);
  window.localStorage.setItem(SEED_KEY, SEED_VERSION);
}
