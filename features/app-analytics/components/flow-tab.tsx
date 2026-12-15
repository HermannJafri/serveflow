"use client";

import { useMemo, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Alert, Card, Segmented, Table, Typography, theme } from "antd";
import { ResponsiveContainer, Sankey, Tooltip } from "recharts";
import { chartChrome } from "@/constants/brand";
import { useThemeStore } from "@/stores/theme-store";
import type { CsvColumn } from "@/lib/utils/csv";
import { useChartColors } from "../hooks/use-chart-colors";
import { buildSankey } from "../lib/flow";
import { formatNumber, formatPercent } from "../lib/format";
import type { AnalyticsFilterState } from "../lib/filters";
import { screenLabel } from "../lib/labels";
import { appAnalyticsService } from "../services/app-analytics-service";
import type { FlowResponse } from "../types";
import { ExportCsvButton } from "./export-csv-button";
import { QueryState } from "./query-state";

const { Text } = Typography;

type FlowLink = FlowResponse["links"][number];

const CSV_COLUMNS: CsvColumn<FlowLink>[] = [
  { header: "From", value: (l) => screenLabel(l.source) },
  { header: "To", value: (l) => screenLabel(l.target) },
  { header: "Moves", value: (l) => l.value },
  { header: "Went back", value: (l) => l.backCount },
  { header: "Back share", value: (l) => formatPercent(l.value ? l.backCount / l.value : null) },
];

interface NodeProps {
  x: number;
  y: number;
  width: number;
  height: number;
  index: number;
  payload: { name: string };
}

function FlowChart({ links }: { links: FlowLink[] }) {
  const { token } = theme.useToken();
  const mode = useThemeStore((s) => s.mode);
  const chrome = chartChrome(mode);
  const colors = useChartColors();
  const sankey = useMemo(() => buildSankey(links, links.length), [links]);

  const Node = ({ x, y, width, height, payload }: NodeProps) => (
    <g>
      <rect x={x} y={y} width={width} height={height} fill={colors.primary} fillOpacity={0.9} rx={2} />
      <text x={x + width + 6} y={y + height / 2} textAnchor="start" dominantBaseline="middle" fontSize={12} fill={chrome.axis}>
        {screenLabel(payload.name)}
      </text>
    </g>
  );

  if (sankey.links.length === 0) return <Alert type="info" showIcon message="Not enough movement between screens to draw." />;
  return (
    <>
      <ResponsiveContainer width="100%" height={Math.max(360, sankey.nodes.length * 34)}>
        <Sankey
          data={{ nodes: sankey.nodes, links: sankey.links }}
          nodePadding={18}
          nodeWidth={12}
          margin={{ top: 8, right: 160, bottom: 8, left: 8 }}
          link={{ stroke: colors.secondary, strokeOpacity: 0.3 }}
          node={Node as never}
        >
          <Tooltip
            contentStyle={{ background: token.colorBgElevated, border: `1px solid ${token.colorBorder}`, borderRadius: token.borderRadius }}
            formatter={(value) => [formatNumber(Number(value)), "Moves"]}
          />
        </Sankey>
      </ResponsiveContainer>
      {sankey.dropped.length > 0 && (
        <Text type="secondary" style={{ display: "block", fontSize: 12.5 }}>
          {sankey.dropped.length} move{sankey.dropped.length === 1 ? "" : "s"} that lead back to a screen already passed (such as going back) are left off the chart, because it cannot draw loops. They are all in the table below.
        </Text>
      )}
    </>
  );
}

export function FlowTab({ filters }: { filters: AnalyticsFilterState }) {
  const [limit, setLimit] = useState(40);
  const query = useQuery({
    queryKey: ["app-analytics", "flow", filters, limit],
    queryFn: () => appAnalyticsService.flow(filters, limit),
    placeholderData: keepPreviousData,
  });

  return (
    <QueryState query={query} isEmpty={(data) => data.links.length === 0} emptyText="No screen-to-screen movement in this range.">
      {(data) => (
        <>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12, gap: 12, flexWrap: "wrap" }}>
            <Segmented<number>
              value={limit}
              onChange={setLimit}
              options={[{ value: 20, label: "Top 20 moves" }, { value: 40, label: "Top 40" }, { value: 80, label: "Top 80" }]}
            />
            <ExportCsvButton filename="app-analytics-flow" columns={CSV_COLUMNS} rows={data.links} />
          </div>
          <Card size="small" title="Where people go next"><FlowChart links={data.links} /></Card>
          <Card size="small" title="All moves" style={{ marginTop: 16 }}>
            <Table<FlowLink>
              size="small"
              rowKey={(l) => `${l.source}>${l.target}`}
              dataSource={data.links}
              pagination={{ pageSize: 20, hideOnSinglePage: true, showSizeChanger: false }}
              scroll={{ x: "max-content" }}
              columns={[
                { title: "From", dataIndex: "source", render: (s: string) => screenLabel(s) },
                { title: "To", dataIndex: "target", render: (s: string) => screenLabel(s) },
                { title: "Moves", dataIndex: "value", align: "right", sorter: (a, b) => a.value - b.value, defaultSortOrder: "descend", render: (n: number) => formatNumber(n) },
                { title: "Went back", dataIndex: "backCount", align: "right", sorter: (a, b) => a.backCount - b.backCount, render: (n: number) => formatNumber(n) },
                { title: "Back share", key: "share", align: "right", render: (_, l) => formatPercent(l.value ? l.backCount / l.value : null) },
              ]}
            />
          </Card>
        </>
      )}
    </QueryState>
  );
}
