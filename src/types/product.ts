export const productCategories = [
  "داروهای عمومی",
  "داروهای تخصصی",
  "مکمل‌ها",
  "محصولات بهداشتی",
  "محصولات آرایشی",
] as const;

export type ProductCategory = (typeof productCategories)[number];

export interface ProductBatch {
  id: string;
  lotNumber: string;
  productionDate: string;
  expiryDate: string;
  quantity: number;
  purchasePrice: number;
  location: string;
}

export interface Product {
  id: string;
  name: string;
  genericName: string;
  sku: string;
  barcode: string;
  category: ProductCategory;
  manufacturer: string;
  supplier: string;
  dosageForm: string;
  strength: string;
  unit: string;
  purchasePrice: number;
  salePrice: number;
  consumerPrice: number;
  taxPercent: number;
  minStock: number;
  maxStock: number;
  reorderPoint: number;
  batches: ProductBatch[];
  notes: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}
