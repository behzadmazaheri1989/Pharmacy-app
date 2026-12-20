import { Suspense } from "react";
import { notFound } from "next/navigation";
import {
  getModuleDefinition,
  moduleDefinitions,
} from "../../../features/workspace/module-config";
import { ModuleView } from "../../../features/workspace/module-view";

export function generateStaticParams() {
  return moduleDefinitions.map(({ slug }) => ({ module: slug }));
}

export default async function ModulePage({
  params,
}: {
  params: Promise<{ module: string }>;
}) {
  const { module: slug } = await params;
  const definition = getModuleDefinition(slug);
  if (!definition) notFound();

  return (
    <Suspense fallback={<div className="table-loading" role="status">در حال بارگذاری...</div>}>
      <ModuleView module={definition} />
    </Suspense>
  );
}
