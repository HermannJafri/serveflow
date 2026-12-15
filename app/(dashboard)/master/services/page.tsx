import { Catalog } from "@/components/demo/desk/admin";
import { CatalogView } from "@/features/catalog/components/catalog-view";

export default function ServicesRoute() {
  if (process.env.NEXT_PUBLIC_APP_MODE === "demo") return <Catalog />;
  return <CatalogView />;
}
