"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Plus, Trash2, X } from "lucide-react";
import { productCategories } from "../../types/product";
import type {
  Product,
  ProductBatch,
  ProductCategory,
} from "../../types/product";

type BatchDraft = Omit<ProductBatch, "id"> & { id?: string };
type ProductDraft = Omit<
  Product,
  "id" | "batches" | "createdAt" | "updatedAt"
> & {
  batches: BatchDraft[];
};

function createEmptyBatch(): BatchDraft {
  return {
    lotNumber: "",
    productionDate: "",
    expiryDate: "",
    quantity: 0,
    purchasePrice: 0,
    location: "",
  };
}

function createDraft(product?: Product): ProductDraft {
  if (product) {
    return {
      name: product.name,
      genericName: product.genericName,
      sku: product.sku,
      barcode: product.barcode,
      category: product.category,
      manufacturer: product.manufacturer,
      supplier: product.supplier,
      dosageForm: product.dosageForm,
      strength: product.strength,
      unit: product.unit,
      purchasePrice: product.purchasePrice,
      salePrice: product.salePrice,
      consumerPrice: product.consumerPrice,
      taxPercent: product.taxPercent,
      minStock: product.minStock,
      maxStock: product.maxStock,
      reorderPoint: product.reorderPoint,
      batches:
        product.batches.length > 0
          ? product.batches.map(({ id, ...batch }) => ({ id, ...batch }))
          : [createEmptyBatch()],
      notes: product.notes,
      isActive: product.isActive,
    };
  }

  return {
    name: "",
    genericName: "",
    sku: "",
    barcode: "",
    category: productCategories[0],
    manufacturer: "",
    supplier: "",
    dosageForm: "",
    strength: "",
    unit: "عدد",
    purchasePrice: 0,
    salePrice: 0,
    consumerPrice: 0,
    taxPercent: 0,
    minStock: 0,
    maxStock: 0,
    reorderPoint: 0,
    batches: [createEmptyBatch()],
    notes: "",
    isActive: true,
  };
}

function newId(): string {
  return crypto.randomUUID();
}

export function ProductForm({
  product,
  existingProducts,
  onClose,
  onSave,
}: {
  product?: Product;
  existingProducts: Product[];
  onClose: () => void;
  onSave: (product: Product) => boolean;
}) {
  const [draft, setDraft] = useState<ProductDraft>(() => createDraft(product));
  const [formError, setFormError] = useState("");

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  function updateField<K extends keyof ProductDraft>(
    key: K,
    value: ProductDraft[K],
  ) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  function updateBatch<K extends keyof BatchDraft>(
    index: number,
    key: K,
    value: BatchDraft[K],
  ) {
    setDraft((current) => ({
      ...current,
      batches: current.batches.map((batch, batchIndex) =>
        batchIndex === index ? { ...batch, [key]: value } : batch,
      ),
    }));
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");

    if (!draft.name.trim() || !draft.sku.trim()) {
      setFormError("نام محصول و کد محصول را وارد کنید.");
      return;
    }

    const duplicateSku = existingProducts.some(
      (item) =>
        item.sku.trim().toLocaleLowerCase() ===
          draft.sku.trim().toLocaleLowerCase() && item.id !== product?.id,
    );
    if (duplicateSku) {
      setFormError("این کد محصول قبلاً ثبت شده است.");
      return;
    }

    const timestamp = new Date().toISOString();
    const savedProduct: Product = {
      ...draft,
      name: draft.name.trim(),
      genericName: draft.genericName.trim(),
      sku: draft.sku.trim(),
      barcode: draft.barcode.trim(),
      manufacturer: draft.manufacturer.trim(),
      supplier: draft.supplier.trim(),
      batches: draft.batches.map((batch) => ({
        ...batch,
        id: batch.id ?? newId(),
        lotNumber: batch.lotNumber.trim(),
        location: batch.location.trim(),
        purchasePrice:
          batch.purchasePrice === 0 ? draft.purchasePrice : batch.purchasePrice,
      })),
      notes: draft.notes.trim(),
      id: product?.id ?? newId(),
      createdAt: product?.createdAt ?? timestamp,
      updatedAt: timestamp,
    };

    if (onSave(savedProduct)) onClose();
  }

  return (
    <div
      className="dialog-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        aria-labelledby="product-dialog-title"
        aria-modal="true"
        className="product-dialog"
        role="dialog"
      >
        <header className="dialog-header">
          <div>
            <h2 id="product-dialog-title">
              {product ? "ویرایش محصول" : "افزودن محصول"}
            </h2>
            <p>اطلاعات پایه و سری ساخت محصول را وارد کنید.</p>
          </div>
          <button
            aria-label="بستن پنجره"
            className="icon-button"
            onClick={onClose}
            type="button"
          >
            <X size={19} />
          </button>
        </header>

        <form className="product-form" onSubmit={handleSubmit}>
          <div className="form-section-title">اطلاعات محصول</div>
          <div className="form-grid">
            <label className="form-field">
              <span>
                نام محصول <b>*</b>
              </span>
              <input
                autoFocus
                onChange={(event) => updateField("name", event.target.value)}
                placeholder="مثلاً استامینوفن ۵۰۰"
                required
                value={draft.name}
              />
            </label>
            <label className="form-field">
              <span>نام ژنریک</span>
              <input
                onChange={(event) =>
                  updateField("genericName", event.target.value)
                }
                placeholder="نام ماده مؤثره"
                value={draft.genericName}
              />
            </label>
            <label className="form-field">
              <span>
                کد محصول (SKU) <b>*</b>
              </span>
              <input
                onChange={(event) => updateField("sku", event.target.value)}
                placeholder="مثلاً MED-001"
                required
                value={draft.sku}
              />
            </label>
            <label className="form-field">
              <span>بارکد</span>
              <input
                dir="ltr"
                onChange={(event) => updateField("barcode", event.target.value)}
                placeholder="اختیاری"
                value={draft.barcode}
              />
            </label>
            <label className="form-field">
              <span>
                دسته‌بندی <b>*</b>
              </span>
              <select
                onChange={(event) =>
                  updateField("category", event.target.value as ProductCategory)
                }
                value={draft.category}
              >
                {productCategories.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
            </label>
            <label className="form-field">
              <span>
                واحد شمارش <b>*</b>
              </span>
              <input
                onChange={(event) => updateField("unit", event.target.value)}
                required
                value={draft.unit}
              />
            </label>
            <label className="form-field">
              <span>شکل دارویی</span>
              <input
                onChange={(event) =>
                  updateField("dosageForm", event.target.value)
                }
                placeholder="قرص، شربت، کپسول..."
                value={draft.dosageForm}
              />
            </label>
            <label className="form-field">
              <span>دوز / قدرت</span>
              <input
                onChange={(event) =>
                  updateField("strength", event.target.value)
                }
                placeholder="مثلاً ۵۰۰ میلی‌گرم"
                value={draft.strength}
              />
            </label>
            <label className="form-field">
              <span>شرکت تولیدکننده</span>
              <input
                onChange={(event) =>
                  updateField("manufacturer", event.target.value)
                }
                value={draft.manufacturer}
              />
            </label>
            <label className="form-field">
              <span>شرکت پخش</span>
              <input
                onChange={(event) =>
                  updateField("supplier", event.target.value)
                }
                value={draft.supplier}
              />
            </label>
          </div>

          <div className="form-section-title">قیمت‌گذاری و موجودی</div>
          <div className="form-grid form-grid-four">
            <label className="form-field">
              <span>قیمت خرید (تومان)</span>
              <input
                min="0"
                onChange={(event) =>
                  updateField("purchasePrice", Number(event.target.value))
                }
                type="number"
                value={draft.purchasePrice}
              />
            </label>
            <label className="form-field">
              <span>قیمت فروش (تومان)</span>
              <input
                min="0"
                onChange={(event) =>
                  updateField("salePrice", Number(event.target.value))
                }
                type="number"
                value={draft.salePrice}
              />
            </label>
            <label className="form-field">
              <span>قیمت مصرف‌کننده</span>
              <input
                min="0"
                onChange={(event) =>
                  updateField("consumerPrice", Number(event.target.value))
                }
                type="number"
                value={draft.consumerPrice}
              />
            </label>
            <label className="form-field">
              <span>مالیات (%)</span>
              <input
                min="0"
                onChange={(event) =>
                  updateField("taxPercent", Number(event.target.value))
                }
                type="number"
                value={draft.taxPercent}
              />
            </label>
            <label className="form-field">
              <span>حداقل موجودی</span>
              <input
                min="0"
                onChange={(event) =>
                  updateField("minStock", Number(event.target.value))
                }
                type="number"
                value={draft.minStock}
              />
            </label>
            <label className="form-field">
              <span>حداکثر موجودی</span>
              <input
                min="0"
                onChange={(event) =>
                  updateField("maxStock", Number(event.target.value))
                }
                type="number"
                value={draft.maxStock}
              />
            </label>
            <label className="form-field">
              <span>نقطه سفارش مجدد</span>
              <input
                min="0"
                onChange={(event) =>
                  updateField("reorderPoint", Number(event.target.value))
                }
                type="number"
                value={draft.reorderPoint}
              />
            </label>
          </div>

          <div className="batch-heading">
            <div className="form-section-title">سری ساخت و تاریخ انقضا</div>
            <button
              className="add-batch-button"
              onClick={() =>
                setDraft((current) => ({
                  ...current,
                  batches: [...current.batches, createEmptyBatch()],
                }))
              }
              type="button"
            >
              <Plus size={15} />
              افزودن سری ساخت
            </button>
          </div>

          <div className="batch-list">
            {draft.batches.map((batch, index) => (
              <div className="batch-row" key={batch.id ?? `new-${index}`}>
                <label className="form-field">
                  <span>شماره سری ساخت</span>
                  <input
                    onChange={(event) =>
                      updateBatch(index, "lotNumber", event.target.value)
                    }
                    placeholder="شماره بچ"
                    value={batch.lotNumber}
                  />
                </label>
                <label className="form-field">
                  <span>تعداد موجود</span>
                  <input
                    min="0"
                    onChange={(event) =>
                      updateBatch(index, "quantity", Number(event.target.value))
                    }
                    type="number"
                    value={batch.quantity}
                  />
                </label>
                <label className="form-field">
                  <span>تاریخ تولید</span>
                  <input
                    onChange={(event) =>
                      updateBatch(index, "productionDate", event.target.value)
                    }
                    type="date"
                    value={batch.productionDate}
                  />
                </label>
                <label className="form-field">
                  <span>تاریخ انقضا</span>
                  <input
                    onChange={(event) =>
                      updateBatch(index, "expiryDate", event.target.value)
                    }
                    type="date"
                    value={batch.expiryDate}
                  />
                </label>
                <label className="form-field batch-location">
                  <span>محل نگهداری</span>
                  <input
                    onChange={(event) =>
                      updateBatch(index, "location", event.target.value)
                    }
                    placeholder="مثلاً قفسه A-2"
                    value={batch.location}
                  />
                </label>
                <button
                  aria-label={`حذف سری ساخت ${index + 1}`}
                  className="remove-batch-button"
                  disabled={draft.batches.length === 1}
                  onClick={() =>
                    setDraft((current) => ({
                      ...current,
                      batches: current.batches.filter(
                        (_, batchIndex) => batchIndex !== index,
                      ),
                    }))
                  }
                  type="button"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
          </div>

          <label className="form-field notes-field">
            <span>توضیحات</span>
            <textarea
              onChange={(event) => updateField("notes", event.target.value)}
              rows={2}
              value={draft.notes}
            />
          </label>

          <label className="product-active-toggle">
            <input
              checked={draft.isActive}
              onChange={(event) =>
                updateField("isActive", event.target.checked)
              }
              type="checkbox"
            />
            <span>محصول فعال باشد و در فهرست فروش نمایش داده شود</span>
          </label>
          {formError && (
            <p className="form-error" role="alert">
              {formError}
            </p>
          )}

          <footer className="dialog-footer">
            <button
              className="secondary-button"
              onClick={onClose}
              type="button"
            >
              انصراف
            </button>
            <button className="primary-button" type="submit">
              {product ? "ذخیره تغییرات" : "ثبت محصول"}
            </button>
          </footer>
        </form>
      </section>
    </div>
  );
}
