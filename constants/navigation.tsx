import { PRODUCT_NAME } from "@/constants/product";
import {
  AccountBookOutlined,
  AppstoreOutlined,
  BankOutlined,
  BarChartOutlined,
  CheckCircleOutlined,
  CalendarOutlined,
  CustomerServiceOutlined,
  DashboardOutlined,
  EnvironmentOutlined,
  FileTextOutlined,
  FundOutlined,
  HistoryOutlined,
  IdcardOutlined,
  NotificationOutlined,
  PieChartOutlined,
  QuestionCircleOutlined,
  RiseOutlined,
  SafetyCertificateOutlined,
  ScheduleOutlined,
  SettingOutlined,
  ShopOutlined,
  SolutionOutlined,
  TagOutlined,
  TeamOutlined,
  ThunderboltOutlined,
  UserOutlined,
  PhoneOutlined,
  WalletOutlined,
} from "@ant-design/icons";
import type { MenuProps } from "antd";

export type DashboardMenuItem = Required<MenuProps>["items"][number];

/**
 * Sidebar information architecture.
 *
 * The groups below are the *backend's* own permission groups, verbatim from
 * `rules.service.ts` (Overview, People, HR Admin, Customers,
 * Operations, Commerce, Support, Admin). Matching them means the
 * Rules screen and the sidebar describe the dashboard the same way, instead
 * of the two disagreeing as they did before.
 *
 * Every `key` is a real route AND the permission key the backend checks, so
 * regrouping here changes labelling and ordering only — never access control.
 *
 * Ordering within the sidebar is by daily traffic, not by the backend's
 * declaration order: Operations sits directly under Home because that is
 * where an ops user spends the day, and Admin sinks to the bottom.
 */
export const DASHBOARD_MENU_ITEMS: DashboardMenuItem[] = [
  {
    key: "grp-overview",
    type: "group",
    label: "Overview",
    children: [
      { key: "/", icon: <DashboardOutlined />, label: "Home" },
      // Everyone's own attendance and leave; see ALWAYS_VIEWABLE in use-access.
      { key: "/my-attendance", icon: <ScheduleOutlined />, label: "My Attendance" },
      { key: "/my-pay", icon: <WalletOutlined />, label: "My Pay" },
    ],
  },
  {
    key: "grp-operations",
    type: "group",
    label: "Operations",
    children: [
      { key: "/bookings", icon: <CalendarOutlined />, label: "Bookings" },
      {
        key: "/bookings/capacity-planning",
        icon: <ScheduleOutlined />,
        label: "Capacity Planning",
      },
      { key: "/telesales", icon: <PhoneOutlined />, label: "Telesales" },
      { key: "/telecalling", icon: <CustomerServiceOutlined />, label: "Telecalling" },
      { key: "/cash-collection", icon: <WalletOutlined />, label: "Cash Collection" },
      { key: "/expenses", icon: <AccountBookOutlined />, label: "Expenses" },
      { key: "/invoices", icon: <FileTextOutlined />, label: "Invoices" },
      { key: "/advances", icon: <WalletOutlined />, label: "Advances" },
    ],
  },
  {
    key: "grp-people",
    type: "group",
    label: "People",
    children: [
      { key: "/heroes", icon: <ThunderboltOutlined />, label: "Heroes" },
      { key: "/employees", icon: <IdcardOutlined />, label: "Employees" },
    ],
  },
  {
    key: "grp-hr",
    type: "group",
    label: "HR Admin",
    children: [
      // Honest label: this section holds leaves, quotas, attendance for both
      // staff and heroes, the HR summary, and the login audit log.
      { key: "/hra/leaves", icon: <SolutionOutlined />, label: "Leaves & Attendance" },
      { key: "/hra/hero-performance", icon: <RiseOutlined />, label: "Hero Performance" },
      { key: "/hra/payroll", icon: <BankOutlined />, label: "Payroll & Policies" },
      // Push notifications live in Admin → Social Posts, with every other
      // notification heroes and customers get.
    ],
  },
  {
    key: "grp-customers",
    type: "group",
    label: "Customers",
    children: [
      { key: "/customers", icon: <UserOutlined />, label: "Customers" },
    ],
  },
  {
    key: "grp-app-analytics",
    type: "group",
    label: "Customer App Analytics",
    // One page with eight tabs; each tab is its own permission (`/app-analytics#<tab>`),
    // and the menu entry shows if any of them is allowed.
    children: [
      { key: "/app-analytics", icon: <FundOutlined />, label: "App Analytics" },
      // App Analytics' Meta check on its own page, under the same permission
      // (/app-analytics#meta, see ROUTE_KEYS in use-access), so it is one click
      // away rather than a tab deep. The tab stays where it was.
      { key: "/meta-analytics", icon: <CheckCircleOutlined />, label: "Meta Analytics" },
      // Registrations and bookings by source (Facebook, Google, ...), day by
      // day. Same permission as Meta Analytics (ROUTE_KEYS in use-access).
      { key: "/source-analytics", icon: <PieChartOutlined />, label: "Source Analytics" },
    ],
  },
  {
    key: "grp-commerce",
    type: "group",
    label: "Commerce",
    children: [{ key: "/shop", icon: <ShopOutlined />, label: `${PRODUCT_NAME} Shop` }],
  },
  {
    key: "grp-support",
    type: "group",
    label: "Support",
    children: [
      { key: "/support", icon: <CustomerServiceOutlined />, label: "Support Chat" },
    ],
  },
  {
    key: "grp-admin",
    type: "group",
    label: "Admin",
    children: [
      // Everything set up once and then left alone: what the apps post and
      // notify, the geography and catalog the product is built on, the help
      // content, the imported legacy content, access and settings. Engagement
      // and Master Data are gone as sections — none of this is daily work.
      // One entry, not a submenu: the four report pages have no permission
      // keys of their own and inherit "/reports" by prefix match, so listing
      // them as separate routes would 403 every non-super-admin role.
      { key: "/reports", icon: <BarChartOutlined />, label: "Reports" },
      { key: "/offers", icon: <TagOutlined />, label: "Offers & Promos" },
      { key: "/social", icon: <NotificationOutlined />, label: "Social Posts" },
      { key: "/master/geography", icon: <EnvironmentOutlined />, label: "Geography" },
      { key: "/master/services", icon: <AppstoreOutlined />, label: "Services" },
      { key: "/faqs", icon: <QuestionCircleOutlined />, label: "Help & FAQs" },
      { key: "/legacy-content", icon: <HistoryOutlined />, label: "Legacy Content" },
      { key: "/rules", icon: <SafetyCertificateOutlined />, label: "Access Control" },
      { key: "/settings", icon: <SettingOutlined />, label: "Settings" },
    ],
  },
];

/** Icons reused by the Home page's quick-jump tiles. */
export const SECTION_ICONS = {
  bookings: <CalendarOutlined />,
  heroes: <ThunderboltOutlined />,
  customers: <TeamOutlined />,
  cash: <WalletOutlined />,
  reports: <BarChartOutlined />,
  support: <CustomerServiceOutlined />,
  documents: <FileTextOutlined />,
} as const;

function isGroup(item: DashboardMenuItem): boolean {
  return !!item && "type" in item && item.type === "group";
}

/**
 * Flat route -> label lookup, derived from the menu rather than duplicated.
 * Group rows are skipped: their keys (`grp-*`) are not routes.
 */
function flattenMenuLabels(items: DashboardMenuItem[], map: Map<string, string>): void {
  for (const item of items) {
    if (!item || !("key" in item) || item.key == null) continue;
    if (!isGroup(item) && "label" in item && typeof item.label === "string") {
      map.set(String(item.key), item.label);
    }
    if ("children" in item && Array.isArray(item.children)) {
      flattenMenuLabels(item.children as DashboardMenuItem[], map);
    }
  }
}

/**
 * Pages reached from inside a section rather than the sidebar, each guarded
 * by its own permission: the reports under Reports.
 */
export const DASHBOARD_SUB_ROUTES: ReadonlyArray<{ route: string; label: string; parent: string }> = [
  { route: "/reports/bookings", label: "Bookings Report", parent: "/reports" },
  { route: "/reports/sales", label: "Sales Report", parent: "/reports" },
  { route: "/reports/tasks", label: "Tasks Report", parent: "/reports" },
  { route: "/reports/users", label: "Users Report", parent: "/reports" },
  { route: "/reports/customers", label: "Customers Report", parent: "/reports" },
  { route: "/reports/repeat-bookings", label: "Service Performance", parent: "/reports" },
  { route: "/reports/profit-loss", label: "Profit & Loss", parent: "/reports" },
];

export const DASHBOARD_ROUTE_LABELS: ReadonlyMap<string, string> = (() => {
  const map = new Map<string, string>();
  flattenMenuLabels(DASHBOARD_MENU_ITEMS, map);
  for (const sub of DASHBOARD_SUB_ROUTES) map.set(sub.route, sub.label);
  return map;
})();

/**
 * Which sidebar group each route belongs to — used for the header breadcrumb
 * so a user always knows which part of the dashboard they are standing in.
 */
export const DASHBOARD_ROUTE_GROUPS: ReadonlyMap<string, string> = (() => {
  const map = new Map<string, string>();
  for (const group of DASHBOARD_MENU_ITEMS) {
    if (!group || !isGroup(group) || !("children" in group)) continue;
    const groupLabel = String((group as { label?: unknown }).label ?? "");
    const walk = (items: DashboardMenuItem[]) => {
      for (const item of items) {
        if (!item || !("key" in item) || item.key == null) continue;
        map.set(String(item.key), groupLabel);
        if ("children" in item && Array.isArray(item.children)) {
          walk(item.children as DashboardMenuItem[]);
        }
      }
    };
    walk(group.children as DashboardMenuItem[]);
  }
  for (const sub of DASHBOARD_SUB_ROUTES) {
    const group = map.get(sub.parent);
    if (group) map.set(sub.route, group);
  }
  return map;
})();

/**
 * Routes the shell resolves the current pathname against, longest-first.
 * Ordering doubles as the fallback priority when a role is denied its
 * current route. Home is last: it is always allowed, so listing it first
 * would make it the fallback for every role.
 */
export const DASHBOARD_LEAF_ROUTES = [
  "/bookings",
  "/bookings/capacity-planning",
  "/telesales",
  "/telecalling",
  "/cash-collection",
  "/expenses",
  "/invoices",
  "/advances",
  "/heroes",
  "/employees",
  "/hra/leaves",
  "/hra/hero-performance",
  "/hra/payroll",
  "/customers",
  "/app-analytics",
  "/meta-analytics",
  "/source-analytics",
  "/shop",
  "/support",
  "/reports",
  // Each report is guarded on its own; the longest match wins.
  "/reports/bookings",
  "/reports/sales",
  "/reports/tasks",
  "/reports/users",
  "/reports/customers",
  "/reports/repeat-bookings",
  "/reports/profit-loss",
  "/offers",
  "/social",
  "/master/geography",
  "/master/services",
  "/faqs",
  "/legacy-content",
  "/rules",
  "/settings",
  "/my-attendance",
  "/my-pay",
  "/",
];

