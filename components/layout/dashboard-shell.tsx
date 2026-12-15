"use client";

import { useEffect, useMemo, useState } from "react";
import { useDemoControls } from "@/components/demo/controls";
import { PRODUCT_NAME } from "@/constants/product";
import { ProductWordmark } from "@/components/layout/product-wordmark";
import { usePathname, useRouter } from "next/navigation";
import {
  App,
  Avatar,
  Badge,
  Button,
  ConfigProvider,
  Dropdown,
  Layout,
  Menu,
  Result,
  Spin,
  Tooltip,
  type MenuProps,
} from "antd";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  DownOutlined,
  LogoutOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  CustomerServiceOutlined,
} from "@ant-design/icons";
import { getDashboardSocket } from "@/services/socket/dashboard-socket";
import { supportService } from "@/features/support/services/support-service";
import { useAccess } from "@/features/access/hooks/use-access";
import { palette } from "@/constants/brand";
import {
  DASHBOARD_LEAF_ROUTES,
  DASHBOARD_MENU_ITEMS,
  DASHBOARD_ROUTE_GROUPS,
  DASHBOARD_ROUTE_LABELS,
  type DashboardMenuItem,
} from "@/constants/navigation";
import { useMediaQuery } from "@/hooks/use-media-query";
import { useDashboardSocket } from "@/hooks/use-dashboard-socket";
import { useNewBookingSound, useSupportChatSound } from "@/hooks/use-notification-sound";
import { formatRole } from "@/lib/utils/format";
import { useAuthStore } from "@/stores/auth-store";
import { useThemeStore } from "@/stores/theme-store";
import { DiwaliBanner } from "@/components/festive/diwali-banner";
import { DiwaliSky } from "@/components/festive/diwali-sky";
import { HraAutoCheckIn } from "@/features/hra/components/auto-checkin";
import { PunchOutModal } from "@/features/hra/components/punch-out-modal";
import { getTodayAttendance } from "@/features/hra/services/hra-service";
import { ThemeSwitcher } from "./theme-switcher";
import { HeaderCalendarWidget } from "./header-calendar-widget";

const { Header, Sider, Content } = Layout;

const SIDEBAR_WIDTH = 248;
const SIDEBAR_COLLAPSED_WIDTH = 72;


function getSelectedRoute(pathname: string): string {
  return (
    DASHBOARD_LEAF_ROUTES.slice()
      .sort((a, b) => b.length - a.length)
      .find((route) => pathname === route || pathname.startsWith(`${route}/`)) ?? "/"
  );
}

function hasChildren(item: DashboardMenuItem): item is DashboardMenuItem & { children: DashboardMenuItem[] } {
  return !!item && "children" in item && Array.isArray(item.children);
}

/**
 * Drops every item the role cannot open. Groups are kept only while at least
 * one child survives, so a role never sees an empty "Commerce" heading.
 */
function filterMenuItems(
  items: DashboardMenuItem[],
  canView: (route: string) => boolean,
): DashboardMenuItem[] {
  return items
    .map((item) => {
      if (!item || !("key" in item)) return item;
      if (hasChildren(item)) {
        const children = filterMenuItems(item.children, canView);
        return children.length > 0 ? { ...item, children } : null;
      }
      return canView(String(item.key)) ? item : null;
    })
    .filter(Boolean) as DashboardMenuItem[];
}

/** Replaces the label of one route, wherever in the tree it sits. */
function decorateLabel(
  items: DashboardMenuItem[],
  routeKey: string,
  render: (label: React.ReactNode) => React.ReactNode,
): DashboardMenuItem[] {
  return items.map((item) => {
    if (!item || !("key" in item)) return item;
    if (hasChildren(item)) {
      return { ...item, children: decorateLabel(item.children, routeKey, render) };
    }
    if (item.key === routeKey && "label" in item) {
      return { ...item, label: render(item.label) } as DashboardMenuItem;
    }
    return item;
  });
}

/**
 * The same, for the icon. A collapsed rail shows only icons, so a badge on the
 * label is not rendered and the one thing telling somebody a customer is
 * waiting disappears exactly when the sidebar is narrowest.
 */
function decorateIcon(
  items: DashboardMenuItem[],
  routeKey: string,
  render: (icon: React.ReactNode) => React.ReactNode,
): DashboardMenuItem[] {
  return items.map((item) => {
    if (!item || !("key" in item)) return item;
    if (hasChildren(item)) {
      return { ...item, children: decorateIcon(item.children, routeKey, render) };
    }
    if (item.key === routeKey && "icon" in item) {
      return { ...item, icon: render(item.icon) } as DashboardMenuItem;
    }
    return item;
  });
}

/**
 * A collapsed 72px rail has no room for group headings, so groups dissolve
 * into their items with a hairline between each group instead.
 */
function flattenGroups(items: DashboardMenuItem[]): DashboardMenuItem[] {
  const out: DashboardMenuItem[] = [];
  items.forEach((item, index) => {
    if (item && "type" in item && item.type === "group" && hasChildren(item)) {
      if (index > 0) out.push({ type: "divider", key: `div-${index}` } as DashboardMenuItem);
      out.push(...item.children);
    } else {
      out.push(item);
    }
  });
  return out;
}

function initials(name?: string | null): string {
  if (!name) return "?";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : parts[0].slice(0, 2);
  return letters.toUpperCase();
}

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { message } = App.useApp();
  const { reset, download } = useDemoControls();
  const demo = process.env.NEXT_PUBLIC_APP_MODE === "demo";
  const isMobile = useMediaQuery("(max-width: 991px)");
  const [desktopCollapsed, setDesktopCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, logout, hasHydrated, isAuthenticated } = useAuthStore();
  const mode = useThemeStore((state) => state.mode);
  const diwali = useThemeStore((state) => state.diwali);
  const p = palette(mode);

  const [punchOutOpen, setPunchOutOpen] = useState(false);
  // Today's row, so sign-out knows whether there is a day to close. Refetched
  // on focus because the punch-in may have happened in another tab.
  const { data: todayAttendance } = useQuery({
    queryKey: ["hra-attendance-today"],
    queryFn: getTodayAttendance,
    enabled: isAuthenticated(),
  });
  /**
   * Whether sign-out should offer a punch-out: whenever today has a real
   * punch-in, at any hour and however many times.
   *
   * It used to wait for the shift to end and to stop after the first
   * punch-out, so somebody signing out early, or again after coming back, was
   * never asked. Punching out again is fine — the last punch-out is the one
   * that counts for the day's hours — and signing out without one is always
   * one click. An admin's automatic present day is not a punch-in and is
   * never asked about.
   */
  const canPunchOut = !demo && Boolean(todayAttendance?.checkInAt && todayAttendance.checkoutReason !== "AUTO_PRESENT");

  useDashboardSocket();
  // Rings wherever the operator is, not only on the Bookings page.
  useNewBookingSound();
  useSupportChatSound();

  const authenticated = isAuthenticated();
  const selectedKey = useMemo(() => /^\/hra\/employees\/\d+$/.test(pathname) ? "/employees" : getSelectedRoute(pathname), [pathname]);
  const pageTitle = DASHBOARD_ROUTE_LABELS.get(selectedKey);
  const pageGroup = DASHBOARD_ROUTE_GROUPS.get(selectedKey);

  // What this person may open comes from the server (GET /access/me); the API
  // enforces the same answer, this only decides what to show.
  const access = useAccess();
  const { canView } = access;
  const accessReady = access.ready || access.failed;
  const currentRouteAllowed = canView(selectedKey);
  const fallbackRoute = DASHBOARD_LEAF_ROUTES.find((route) => canView(route)) ?? null;

  // ── Support chat unread badge ────────────────────────────────────────────
  const qc = useQueryClient();
  const { data: unreadSupport = { unread: 0 } } = useQuery({
    queryKey: ["support-unread"],
    queryFn: () => supportService.unreadCount(),
    refetchInterval: 30_000,
    enabled: authenticated && canView("/support"),
  });
  useEffect(() => {
    if (!authenticated) return;
    const socket = getDashboardSocket();
    const refresh = () => {
      qc.invalidateQueries({ queryKey: ["support-unread"] });
      qc.invalidateQueries({ queryKey: ["support-threads"] });
    };
    socket.on("support:message:new", refresh);
    socket.on("support:thread:updated", refresh);
    socket.on("support:thread:deleted", refresh);
    return () => {
      socket.off("support:message:new", refresh);
      socket.off("support:thread:updated", refresh);
      socket.off("support:thread:deleted", refresh);
    };
  }, [qc, authenticated]);

  const collapsed = isMobile ? !mobileOpen : desktopCollapsed;
  // On mobile the sidebar is an overlay drawer, so it takes no layout width.
  const collapsedWidth = isMobile ? 0 : SIDEBAR_COLLAPSED_WIDTH;
  const layoutSidebarWidth = isMobile ? 0 : collapsed ? SIDEBAR_COLLAPSED_WIDTH : SIDEBAR_WIDTH;

  // Threads still waiting on a reply, which is what "pending" means to the
  // person who has to answer them. Opening a thread clears unreadByAdmin, so
  // counting that alone made a conversation somebody read and left unanswered
  // disappear from the sidebar. Falls back to unread against a backend too old
  // to send it.
  const pendingSupport = unreadSupport.pending ?? unreadSupport.unread;

  const visibleMenuItems = useMemo(() => {
    let items = DASHBOARD_MENU_ITEMS;
    if (pendingSupport > 0) {
      items = decorateLabel(items, "/support", (label) => (
        <span className="dashboard-menu-label-with-badge">
          {label}
          <Badge count={pendingSupport} size="small" color={p.danger} />
        </span>
      ));
    }
    const filtered = filterMenuItems(items, canView);
    // Collapsed, the label and its badge are not rendered at all, so the count
    // rides on the icon instead — a sidebar narrowed to icons is exactly when
    // nothing else is there to say somebody is waiting.
    const withIconBadge = collapsed && !isMobile && pendingSupport > 0
      ? decorateIcon(filtered, "/support", (icon) => (
          <Badge dot color={p.danger} offset={[2, -2]}>{icon}</Badge>
        ))
      : filtered;
    return collapsed && !isMobile ? flattenGroups(withIconBadge) : withIconBadge;
  }, [canView, collapsed, isMobile, p.danger, pendingSupport]);

  // Someone without Home lands on the first screen they do have, instead of a
  // "not allowed" page the moment they sign in.
  useEffect(() => {
    if (access.ready && pathname === "/" && !canView("/") && fallbackRoute && fallbackRoute !== "/") {
      router.replace(fallbackRoute);
    }
  }, [access.ready, canView, fallbackRoute, pathname, router]);

  useEffect(() => {
    if (hasHydrated && !authenticated) {
      router.replace("/login");
    }
  }, [authenticated, hasHydrated, router]);

  // Blocking gate — a dashboard user imported with a temporary password
  // (schema-completion-plan.md §C) must set their own password before any
  // other route is reachable, including direct navigation/bookmarks, not
  // just the moment right after login.
  useEffect(() => {
    if (hasHydrated && authenticated && user?.mustResetPassword) {
      router.replace("/set-password");
    }
  }, [authenticated, hasHydrated, router, user?.mustResetPassword]);

  // Blocking gate — until an admin has checked their documents, an employee
  // gets one screen and nothing else. Unlike mustResetPassword above, which is
  // only a nudge, this one is enforced by the API too (backend
  // middleware/auth.ts), so skipping it here would show a dashboard where every
  // panel fails rather than a way out.
  useEffect(() => {
    if (
      hasHydrated &&
      authenticated &&
      user?.verificationStatus &&
      user.verificationStatus !== "VERIFIED"
    ) {
      router.replace("/verification");
    }
  }, [authenticated, hasHydrated, router, user?.verificationStatus]);

  // Drawers are pinned beside the sidebar (styles/dashboard.css), so they
  // need its live width.
  useEffect(() => {
    document.documentElement.style.setProperty(
      "--dashboard-sidebar-current-width",
      `${layoutSidebarWidth}px`,
    );
    return () => {
      document.documentElement.style.removeProperty("--dashboard-sidebar-current-width");
    };
  }, [layoutSidebarWidth]);

  // Close the mobile drawer whenever the route changes underneath it —
  // adjusted during render (React's pattern for "reset state when a value
  // changes"), not in an effect, which would render twice per navigation.
  const [lastPathname, setLastPathname] = useState(pathname);
  if (lastPathname !== pathname) {
    setLastPathname(pathname);
    setMobileOpen(false);
  }

  if (!hasHydrated || !authenticated || !accessReady) {
    return (
      <div className="dashboard-loading">
        <Spin size="large" />
      </div>
    );
  }


  const signOut = () => {
    logout();
    // Everything cached under the old session goes with it. Signing out here
    // is a client-side navigation, so nothing reloads the page and the query
    // cache would otherwise survive — the next person to sign in on this tab
    // was being shown the previous one's verification details, Aadhaar and
    // bank included, until their own requests came back.
    qc.clear();
    void message.success("Signed out");
    router.replace("/login");
  };

  /**
   * Sign-out is where the working day ends, so it is where the punch-out is
   * asked for. Only when there is a day open to close: someone who never
   * punched in, or already punched out, signs straight out.
   *
   * Never a blocker. Refusing to sign someone out until they punch would not
   * produce a punch-out, it would produce a closed tab and the day left open
   * anyway.
   */
  const handleLogout = () => {
    if (canPunchOut) setPunchOutOpen(true);
    else signOut();
  };

  const userMenu: MenuProps = {
    items: [
      {
        key: "identity",
        disabled: true,
        className: "dashboard-user-menu-identity",
        label: (
          <div>
            <div className="dashboard-user-menu-name">{user?.name}</div>
            <div className="dashboard-user-menu-sub">
              {user?.username} · {user?.role ? formatRole(user.role) : "User"}
            </div>
          </div>
        ),
      },
      { type: "divider" },
      { key: "export", label: "Export local data", onClick: () => void download() },
      { key: "reset", label: "Reset demo data", onClick: () => { reset(); } },
      { key: "logout", icon: <LogoutOutlined />, label: "Sign out", danger: true, onClick: handleLogout },
    ],
  };

  const handleToggleSidebar = () => {
    if (isMobile) {
      setMobileOpen((open) => !open);
      return;
    }
    setDesktopCollapsed((value) => !value);
  };

  const showWordmark = !collapsed || isMobile;

  return (
    <Layout className="dashboard-shell">
      {isMobile && mobileOpen ? (
        <div
          className="dashboard-sidebar-backdrop"
          onClick={() => setMobileOpen(false)}
          aria-hidden
        />
      ) : null}

      <Sider
        trigger={null}
        collapsible
        collapsed={collapsed}
        collapsedWidth={collapsedWidth}
        width={SIDEBAR_WIDTH}
        inert={isMobile && !mobileOpen}
        className={isMobile ? "dashboard-sidebar dashboard-sidebar-mobile" : "dashboard-sidebar"}
      >
        <button
          type="button"
          className={showWordmark ? "dashboard-brand" : "dashboard-brand dashboard-brand-collapsed"}
          onClick={() => router.push("/")}
          aria-label={`${PRODUCT_NAME} — go to Home`}
        >
          <ProductWordmark compact={!showWordmark} />
        </button>

        <ConfigProvider
          theme={{
            components: {
              Menu: {
                darkItemBg: "transparent",
                darkSubMenuItemBg: "transparent",
                darkItemColor: p.sidebarText,
                darkItemHoverColor: "#FFFFFF",
                darkItemHoverBg: p.sidebarHover,
                darkItemSelectedColor: p.sidebarActiveText,
                darkItemSelectedBg: p.sidebarActive,
                darkGroupTitleColor: p.sidebarGroupLabel,
                itemHeight: 36,
                itemBorderRadius: 8,
                itemMarginInline: 12,
                itemMarginBlock: 2,
                iconSize: 16,
                collapsedIconSize: 16,
                collapsedWidth: SIDEBAR_COLLAPSED_WIDTH,
              },
            },
          }}
        >
          <Menu
            theme="dark"
            mode="inline"
            selectedKeys={[selectedKey]}
            items={visibleMenuItems}
            inlineIndent={12}
            onClick={({ key }) => {
              router.push(key);
              if (isMobile) setMobileOpen(false);
            }}
          />
        </ConfigProvider>
      </Sider>

      <Layout className="dashboard-main">
        <Header className="dashboard-header">
          <div className="dashboard-header-left">
            <Tooltip title={collapsed ? "Expand sidebar" : "Collapse sidebar"} placement="bottom">
              <Button
                type="text"
                aria-label="Toggle sidebar"
                aria-expanded={!collapsed}
                className="dashboard-header-toggle"
                icon={collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
                onClick={handleToggleSidebar}
              />
            </Tooltip>
            {pageTitle ? (
              <div className="dashboard-header-titles">
                {pageGroup && pageGroup !== pageTitle ? (
                  <span className="dashboard-header-eyebrow">{pageGroup}</span>
                ) : null}
                <h1 className="dashboard-header-title">{pageTitle}</h1>
              </div>
            ) : null}
          </div>

          <div className="dashboard-header-actions">
            {/* Support, in the bar rather than only in the sidebar.
                A waiting customer is the one thing in this dashboard with
                somebody on the other end of it, and the sidebar entry is out
                of sight on every screen where the sidebar is collapsed. Hidden
                entirely from anyone without the page — an icon that leads to a
                refusal is worse than no icon. */}
            {canView("/support") && (
              <Tooltip
                title={pendingSupport > 0 ? `${pendingSupport} waiting in Support Chat` : "Support Chat"}
                placement="bottom"
              >
                <Badge count={pendingSupport} size="small" offset={[-2, 4]} overflowCount={99}>
                  <Button
                    type="text"
                    aria-label="Support Chat"
                    className="dashboard-header-icon-btn"
                    icon={<CustomerServiceOutlined />}
                    onClick={() => router.push("/support")}
                  />
                </Badge>
              </Tooltip>
            )}
            <strong style={{ color: p.primaryText, fontSize: 12 }}>Demo</strong>
            <ThemeSwitcher />
            <HeaderCalendarWidget />
            <Dropdown classNames={{ root: "jf-desk-popup" }} menu={userMenu} placement="bottomRight" trigger={["click"]}>
              <button type="button" className="dashboard-user-trigger" aria-label="Account menu">
                <Avatar
                  size={32}
                  style={{ backgroundColor: p.primary, color: p.onPrimary, fontWeight: 500, fontSize: 12 }}
                >
                  {initials(user?.name)}
                </Avatar>
                <span className="dashboard-user-meta">
                  <span className="dashboard-user-name">{user?.name}</span>
                  <span className="dashboard-user-role">
                    {user?.role ? formatRole(user.role) : "User"}
                  </span>
                </span>
                <DownOutlined className="dashboard-user-chevron" />
              </button>
            </Dropdown>
          </div>
        </Header>

        <Content className="dashboard-content">
          <div className="dashboard-page">
            {diwali ? <DiwaliBanner compact={pathname !== "/"} /> : null}
            {currentRouteAllowed ? (
              children
            ) : (
              <Result
                status="403"
                title={fallbackRoute ? "Section unavailable" : "No access yet"}
                subTitle={
                  access.failed
                    ? "Local access could not be loaded. Try again or use the account menu to export and reset your demo data."
                    : fallbackRoute
                      ? "You don't have access to this part of the dashboard."
                      : "Nothing in the dashboard has been given to you yet. Ask an admin to set up your access in Access Control."
                }
                extra={
                  access.failed ? (
                    <Button type="primary" onClick={() => void access.refetch()}>Try again</Button>
                  ) : fallbackRoute ? (
                    <Button type="primary" onClick={() => router.replace(fallbackRoute)}>
                      Go to an allowed section
                    </Button>
                  ) : null
                }
              />
            )}
          </div>
        </Content>
      </Layout>
      {/* Post-login attendance prompt for hub-assigned dashboard users */}
      {diwali ? <DiwaliSky /> : null}
      {!demo && <>
      <HraAutoCheckIn />
      <PunchOutModal
        open={punchOutOpen}
        onDone={() => { setPunchOutOpen(false); signOut(); }}
        onSkip={() => { setPunchOutOpen(false); signOut(); }}
        lastPunchOut={todayAttendance?.checkOutAt ?? null}
      />
      </>}
      {/* Dismissible "complete your profile" nudge — same soft-gate pattern as
          mustResetPassword, never blocks the dashboard outright. */}
    </Layout>
  );
}
