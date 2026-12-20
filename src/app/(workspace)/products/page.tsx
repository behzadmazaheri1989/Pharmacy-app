import { Suspense } from "react";
import { ProductsView } from "../../../features/products/products-view";
import { ProductsRoute } from "../../../features/products/products-route";

export default function ProductsPage() {
  return (
    <Suspense fallback={<div className="table-loading" role="status">در حال بارگذاری...</div>}>
      <ProductsRoute fallback={<ProductsView />} />
    </Suspense>
  );
}
