"use client";

import { DemoSessionSync } from "@/components/demo/controls";
import { useLayoutEffect, useEffect, useMemo, useState } from "react";
import { App, ConfigProvider, theme as antdTheme, type ThemeConfig } from "antd";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { INK, RADIUS, fontFamily, palette } from "@/constants/brand";
import { inDiwaliSeason } from "@/lib/festive/diwali";
import { syncTheme, useThemeStore } from "@/stores/theme-store";
import type { ThemeMode } from "@/types";

/**
 * One AntD theme, built from the brand tokens, for both modes.
 *
 * The two branches differ only in the values `palette(mode)` hands back —
 * the token *shape* is identical, which is what keeps a Modal in dark mode
 * from picking up a light-mode surface (the class of bug that was breaking
 * screens before). Anything a component needs should be reachable from a
 * token here or from `palette()`, never a literal hex in a view file.
 */
const getThemeConfig = (mode: ThemeMode): ThemeConfig => {
  const p = palette(mode);
  // Jiffit mode is a light theme — white surfaces, Clean-digo chrome — so it
  // takes AntD's default algorithm and only the palette changes.
  const isDark = mode === "dark";
  const algorithm = isDark ? antdTheme.darkAlgorithm : antdTheme.defaultAlgorithm;
  // Ant uses shade 7 for preset tag text. A stronger step keeps the small
  // labels legible on the tinted backgrounds in both palettes.
  const shades = antdTheme.getDesignToken({ algorithm });

  return {
    algorithm,
    token: {
      colorPrimary: p.primary,
      colorPrimaryHover: p.primaryHover,
      colorPrimaryActive: p.primaryActive,
      colorPrimaryText: p.primaryText,
      colorInfo: p.info,
      colorSuccess: p.success,
      colorWarning: p.warning,
      colorError: p.danger,

      colorLink: p.primaryText,
      colorLinkHover: p.primaryHover,
      colorLinkActive: p.primaryActive,

      borderRadius: RADIUS.md,
      borderRadiusLG: RADIUS.lg,
      borderRadiusSM: RADIUS.sm,

      fontFamily: fontFamily(mode),
      fontSize: 14,
      lineHeight: 1.55,

      colorBgBase: p.canvas,
      colorBgLayout: p.canvas,
      colorBgContainer: p.surface,
      colorBgElevated: p.surfaceRaised,

      colorText: p.text,
      colorTextSecondary: p.textSecondary,
      colorTextTertiary: p.textMuted,
      colorTextHeading: p.heading,

      // On the filter rows the placeholder IS the label — "All cities", "Job
      // date", "Select Status" — so it has to be read, not merely sensed.
      // AntD's own placeholder derives from colorTextQuaternary, which came out
      // at 2.2:1 on the dark surface; this is 6.3:1 dark and 4.8:1 light.
      colorTextPlaceholder: p.textSecondary,
      // Everything else that colour used to cover — disabled text, the arrow on
      // a Select, the range separator — moves up with it, to 3.4:1 dark, enough
      // for a control that is a shape rather than a sentence.
      colorTextQuaternary: p.textMuted,

      colorBorder: p.border,
      colorBorderSecondary: p.borderSubtle,
      colorSplit: p.borderSubtle,
      colorFillAlter: p.surfaceMuted,
      colorFillSecondary: p.surfaceMuted,

      controlOutline: p.primaryBorder,
      // Hover/active fills for list items in every popup: Select options,
      // Dropdown menus, Cascader, TreeSelect. Left to AntD they derive from
      // the primary, which for Clean-digo came out as a heavy mauve block
      // behind the selected menu item.
      controlItemBgHover: p.surfaceMuted,
      controlItemBgActive: p.primarySoft,
      controlItemBgActiveHover: p.primarySoftStrong,
      boxShadow: p.shadowCard,
      boxShadowSecondary: p.shadowRaised,
    },
    components: {
      Button: {
        primaryShadow: "none",
        // White on the primary in both themes (see the dark primary in brand.ts).
        primaryColor: p.onPrimary,
        defaultBorderColor: p.border,
        defaultColor: p.textSecondary,
        defaultHoverColor: p.primaryText,
        defaultHoverBorderColor: p.primary,
        fontWeight: 500,
      },
      Card: {
        colorBorderSecondary: p.border,
        bodyPadding: 20,
        headerFontSize: 15,
        headerBg: "transparent",
        boxShadowTertiary: p.shadowCard,
      },
      // Every colour here is SOLID. Pinned columns and the sticky header are
      // painted over the cells scrolling beneath them, so a translucent
      // header, hover or selection lets that content show through. This is
      // the only place table colours are set: styles/tables.css is layout only.
      Table: {
        headerBg: p.tableHeaderBg,
        headerColor: p.tableHeaderText,
        headerSortActiveBg: p.tableHeaderBg,
        headerSortHoverBg: p.tableHeaderBg,
        fixedHeaderSortActiveBg: p.tableHeaderBg,
        headerFilterHoverBg: p.tableRowHover,
        headerSplitColor: "transparent",
        bodySortBg: p.tableSortBg,
        rowHoverBg: p.tableRowHover,
        rowSelectedBg: p.tableRowSelected,
        rowSelectedHoverBg: p.tableRowSelectedHover,
        rowExpandedBg: p.surfaceMuted,
        borderColor: p.tableBorder,
        expandIconBg: p.surface,
        filterDropdownBg: p.surfaceRaised,
        footerBg: p.surfaceMuted,
        footerColor: p.textSecondary,
        cellPaddingBlock: 12,
        cellPaddingInline: 16,
        cellPaddingBlockSM: 8,
      },
      Tabs: {
        itemColor: p.textSecondary,
        itemSelectedColor: p.primaryText,
        itemHoverColor: p.primaryText,
        itemActiveColor: p.primaryText,
        inkBarColor: p.primary,
        horizontalItemPadding: "10px 0",
        horizontalMargin: "0 0 20px 0",
      },
      Menu: {
        itemSelectedColor: p.primaryText,
        itemSelectedBg: p.primarySoft,
        itemHoverBg: p.primarySoft,
      },
      Input: {
        activeBorderColor: p.primary,
        hoverBorderColor: p.primaryHover,
        activeShadow: `0 0 0 2px ${p.primaryBorder}`,
      },
      InputNumber: {
        activeBorderColor: p.primary,
        hoverBorderColor: p.primaryHover,
        activeShadow: `0 0 0 2px ${p.primaryBorder}`,
      },
      Select: {
        activeBorderColor: p.primary,
        hoverBorderColor: p.primaryHover,
        activeOutlineColor: p.primaryBorder,
        optionSelectedBg: p.primarySoft,
        optionSelectedColor: p.primaryText,
        optionActiveBg: p.surfaceMuted,
      },
      DatePicker: {
        activeBorderColor: p.primary,
        hoverBorderColor: p.primaryHover,
        activeShadow: `0 0 0 2px ${p.primaryBorder}`,
        cellActiveWithRangeBg: p.primarySoft,
      },
      Checkbox: { colorPrimary: p.primary, colorPrimaryHover: p.primaryHover },
      Radio: { colorPrimary: p.primary, colorPrimaryHover: p.primaryHover },
      Switch: { colorPrimary: p.primary, colorPrimaryHover: p.primaryHover },
      Slider: { trackBg: p.primary, trackHoverBg: p.primaryHover },
      Pagination: {
        colorPrimary: p.primaryText,
        colorPrimaryHover: p.primaryHover,
        itemActiveBg: p.primarySoft,
        colorBgTextHover: p.surfaceMuted,
      },
      Segmented: {
        itemSelectedBg: p.surface,
        itemSelectedColor: p.primaryText,
        trackBg: p.surfaceMuted,
      },
      Tag: {
        defaultBg: p.surfaceMuted,
        defaultColor: p.textSecondary,
        green7: shades.green8,
        blue7: shades.blue8,
        cyan7: shades.cyan8,
        gold7: shades.gold9,
        orange7: shades.orange9,
        red7: shades.red8,
        purple7: shades.purple9,
        geekblue7: shades.geekblue8,
        magenta7: shades.magenta8,
        colorSuccess: shades.green8,
        colorInfo: shades.blue8,
        colorWarning: shades.gold9,
      },
      // A selected menu item is drawn in colorPrimary. The dark primary is a
      // fill colour and too dim for text on a dark menu, so menus use the
      // text-weight purple instead.
      Dropdown: { colorPrimary: p.primaryText },
      Statistic: { contentFontSize: 28, titleFontSize: 13 },
      Modal: { headerBg: p.surfaceRaised, contentBg: p.surfaceRaised },
      Drawer: { colorBgElevated: p.surfaceRaised },
      Tooltip: {
        colorBgSpotlight: isDark ? INK.surfaceOverlay : "rgba(15,23,42,0.92)",
      },
      Typography: { titleMarginBottom: 0.4, titleMarginTop: 0.9 },
      Layout: {
        bodyBg: p.canvas,
        headerBg: p.surface,
        siderBg: p.sidebar,
        headerPadding: "0 20px",
      },
      Progress: { defaultColor: p.primary },
      Alert: { colorInfoBg: p.primarySoft, colorInfoBorder: p.primaryBorder },
      Descriptions: { labelBg: p.surfaceMuted },
      Collapse: { headerBg: p.surfaceMuted, contentBg: p.surface },
      Empty: { colorTextDescription: p.textMuted },
    },
  };
};

export function AppProviders({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            retry: (attempt, error) => !("isAxiosError" in error) && attempt < 1,
            staleTime: 30_000,
            refetchOnWindowFocus: false,
          },
        },
      }),
  );
  const mode = useThemeStore((state) => state.mode);
  const diwali = useThemeStore((state) => state.diwali);
  const themeConfig = useMemo(() => getThemeConfig(mode), [mode]);

  // Diwali mode for the season (lib/festive/diwali.ts). After mounting, so
  // the first render matches the server's.
  useEffect(() => {
    if (inDiwaliSeason()) useThemeStore.getState().setDiwali(true);
  }, []);

  useLayoutEffect(syncTheme, []);

  useEffect(() => {
    if (diwali) document.documentElement.dataset.festive = "diwali";
    else delete document.documentElement.dataset.festive;
  }, [diwali]);

  return (
    <QueryClientProvider client={queryClient}>
      <ConfigProvider theme={themeConfig}>
        <App><DemoSessionSync />{children}</App>
      </ConfigProvider>
    </QueryClientProvider>
  );
}
