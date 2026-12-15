"use client";

import { Geography } from "@/components/demo/desk/admin";
import { use } from "react";
import { HubEditorPage } from "@/features/master/components/hub-editor-page";

/** /master/geography/hubs/12 edits hub 12; /master/geography/hubs/new?cityId=3 adds one. */
export default function HubPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ cityId?: string }>;
}) {
  const { id } = use(params);
  const { cityId } = use(searchParams);
  if (process.env.NEXT_PUBLIC_APP_MODE === "demo") return <Geography id={id} />;
  const hubId = id === "new" ? null : Number(id);
  return <HubEditorPage hubId={hubId} cityId={cityId ? Number(cityId) : undefined} />;
}
