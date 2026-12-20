"use client";

import { useEffect, useState, type FormEvent } from "react";
import { X } from "lucide-react";
import type { LocalRecord, RecordValue } from "../../types/local-record";
import type { ModuleDefinition } from "./module-config";

type Values = Record<string, RecordValue>;

function createInitialValues(
  module: ModuleDefinition,
  record?: LocalRecord,
): Values {
  const values: Values = {};
  for (const field of module.fields) {
    const stored = record?.values[field.key];
    if (stored !== undefined) {
      values[field.key] = stored;
    } else if (field.kind === "number") {
      values[field.key] = 0;
    } else if (field.kind === "select" && field.options?.length) {
      values[field.key] = field.options[0];
    } else if (field.kind === "date" && field.required) {
      values[field.key] = new Date().toISOString().slice(0, 10);
    } else {
      values[field.key] = "";
    }
  }
  return values;
}

export function RecordForm({
  module,
  record,
  existingRecords,
  defaultValues,
  onClose,
  onSave,
}: {
  module: ModuleDefinition;
  record?: LocalRecord;
  existingRecords: LocalRecord[];
  defaultValues?: Values;
  onClose: () => void;
  onSave: (values: Values, record?: LocalRecord) => boolean;
}) {
  const [values, setValues] = useState<Values>(() =>
    record
      ? createInitialValues(module, record)
      : { ...createInitialValues(module), ...defaultValues },
  );
  const [formError, setFormError] = useState("");

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  function updateField(key: string, value: RecordValue) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");
    const requiredFields = module.fields.filter((field) => field.required);
    const missingField = requiredFields.find(
      (field) =>
        values[field.key] === undefined ||
        String(values[field.key]).trim().length === 0,
    );
    if (missingField) {
      setFormError(`فیلد «${missingField.label}» را تکمیل کنید.`);
      return;
    }

    const uniqueField = ["sku", "username", "invoiceNumber", "orderNumber"].find(
      (key) => module.fields.some((field) => field.key === key),
    );
    if (uniqueField) {
      const candidate = String(values[uniqueField]).trim().toLocaleLowerCase();
      const duplicate = existingRecords.some(
        (item) =>
          item.id !== record?.id &&
          String(item.values[uniqueField] ?? "")
            .trim()
            .toLocaleLowerCase() === candidate,
      );
      if (duplicate) {
        setFormError("این شناسه قبلاً ثبت شده است.");
        return;
      }
    }

    const normalizedValues = Object.fromEntries(
      module.fields.map((field) => {
        const value = values[field.key] ?? "";
        return [
          field.key,
          field.kind === "number"
            ? Number(value) || 0
            : typeof value === "string"
              ? value.trim()
              : value,
        ];
      }),
    );

    if (onSave(normalizedValues, record)) onClose();
  }

  return (
    <div
      className="dialog-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        aria-labelledby="record-dialog-title"
        aria-modal="true"
        className="product-dialog record-dialog"
        role="dialog"
      >
        <header className="dialog-header">
          <div>
            <h2 id="record-dialog-title">
              {record ? `ویرایش ${module.singular}` : `افزودن ${module.singular}`}
            </h2>
            <p>{module.description}</p>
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
          <div className="form-grid record-form-grid">
            {module.fields.map((field, index) => {
              const value = values[field.key] ?? "";
              const id = `record-field-${field.key}`;
              return (
                <label
                  className={`form-field${field.kind === "textarea" ? " is-wide" : ""}`}
                  htmlFor={id}
                  key={field.key}
                >
                  <span>
                    {field.label}
                    {field.required && <b> *</b>}
                  </span>
                  {field.kind === "select" ? (
                    <select
                      autoFocus={index === 0}
                      id={id}
                      onChange={(event) =>
                        updateField(field.key, event.target.value)
                      }
                      required={field.required}
                      value={String(value)}
                    >
                      {(field.options ?? []).map((option) => (
                        <option key={option} value={option}>
                          {option}
                        </option>
                      ))}
                    </select>
                  ) : field.kind === "textarea" ? (
                    <textarea
                      autoFocus={index === 0}
                      id={id}
                      onChange={(event) =>
                        updateField(field.key, event.target.value)
                      }
                      required={field.required}
                      rows={3}
                      value={String(value)}
                    />
                  ) : (
                    <div className="record-input-wrap">
                      <input
                        autoFocus={index === 0}
                        dir={field.kind === "number" ? "ltr" : undefined}
                        id={id}
                        min={field.kind === "number" ? "0" : undefined}
                        onChange={(event) =>
                          updateField(
                            field.key,
                            field.kind === "number"
                              ? Number(event.target.value)
                              : event.target.value,
                          )
                        }
                        placeholder={field.placeholder}
                        required={field.required}
                        type={field.kind ?? "text"}
                        value={String(value)}
                      />
                      {field.unit && <small>{field.unit}</small>}
                    </div>
                  )}
                </label>
              );
            })}
          </div>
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
              {record ? "ذخیره تغییرات" : `ثبت ${module.singular}`}
            </button>
          </footer>
        </form>
      </section>
    </div>
  );
}
