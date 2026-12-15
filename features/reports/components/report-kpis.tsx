"use client";

import { Col, Row, Typography, theme } from "antd";
import { palette } from "@/constants/brand";
import { useThemeStore } from "@/stores/theme-store";
import type { ThemeMode } from "@/types";

const { Text, Title } = Typography;

/**
 * Tile tones. The names are the old AdminLTE helper names the report views
 * already pass (`navy`, `green`, …), so no call site changes. The values now
 * resolve per theme from the brand palette: the old fixed navy (#001f3f) was
 * all but invisible on the dark canvas.
 */
export type KpiColor = "navy" | "orange" | "info" | "green" | "red" | "purple";

export function kpiColor(color: KpiColor, mode: ThemeMode): string {
  const p = palette(mode);
  switch (color) {
    case "navy":
      return p.heading;
    case "orange":
      return p.warning;
    case "info":
      return p.info;
    case "green":
      return p.success;
    case "red":
      return p.danger;
    case "purple":
      return p.primaryText;
  }
}

export interface Kpi {
  label: string;
  value: string;
  color: KpiColor;
}

/**
 * A row of big numbers over small uppercase captions, with hairline
 * separators between tiles.
 */
export function KpiTiles({ items }: { items: Kpi[] }) {
  const { token } = theme.useToken();
  const mode = useThemeStore((s) => s.mode);
  const span = Math.max(24 / items.length, 6);

  return (
    <Row>
      {items.map((item, index) => (
        <Col
          key={item.label}
          xs={12}
          sm={span}
          style={{
            textAlign: "center",
            padding: "8px 4px",
            borderRight: index < items.length - 1 ? `1px solid ${token.colorSplit}` : undefined,
          }}
        >
          <Title
            level={4}
            style={{ color: kpiColor(item.color, mode), margin: 0, fontVariantNumeric: "tabular-nums" }}
          >
            {item.value}
          </Title>
          <Text type="secondary" style={{ fontSize: 12, textTransform: "uppercase", letterSpacing: "0.04em" }}>
            {item.label}
          </Text>
        </Col>
      ))}
    </Row>
  );
}

export function formatRupees(value: number | null): string {
  if (value === null) return "—";
  return `₹${value.toLocaleString("en-IN")}`;
}

export function formatCount(value: number | null): string {
  if (value === null) return "—";
  return value.toLocaleString("en-IN");
}
