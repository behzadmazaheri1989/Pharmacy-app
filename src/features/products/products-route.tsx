"use client";

import { useSearchParams } from "next/navigation";
import type { ReactNode } from "react";
import { ProductDetail } from "../details/product-detail";

export function ProductsRoute({ fallback }: { fallback: ReactNode }) {
  const productId = useSearchParams().get("detail");
  return productId ? <ProductDetail id={productId} /> : fallback;
}
