"use client";

import { Result, Tabs } from "antd";
import { useAllowedTabs } from "@/features/access/hooks/use-access";
import { CategoriesTab } from "./categories-tab";
import { GroupsTab } from "./groups-tab";
import { HubAvailabilityTab } from "./hub-availability-tab";
import { ServicesTab } from "./services-tab";

export function CatalogView() {
  const tabItems = [
    { key: "categories", label: "Categories", children: <CategoriesTab /> },
    { key: "groups", label: "Service Groups", children: <GroupsTab /> },
    { key: "services", label: "Services", children: <ServicesTab /> },
    { key: "hub-availability", label: "Hub Catalog", children: <HubAvailabilityTab /> },
  ];
  const allowedTabs = useAllowedTabs("/master/services", tabItems);

  return (
    <div>
      {allowedTabs.length > 0 ? <Tabs items={allowedTabs} /> : <Result status="403" title="No service tabs allowed" />}
    </div>
  );
}
