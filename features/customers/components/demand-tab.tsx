"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { GoogleMap, InfoWindow, Marker } from "@react-google-maps/api";
import {
  Card, Col, DatePicker, Empty, Row, Segmented, Space, Spin, Statistic, Tag, Tooltip, Typography,
  type TableProps,
} from "antd";
import {
  EnvironmentOutlined, FieldNumberOutlined, NotificationOutlined, SearchOutlined, TeamOutlined,
} from "@ant-design/icons";
import dayjs, { type Dayjs } from "dayjs";
import { DataTable } from "@/components/shared/data-table";
import { TypewriterSearchInput } from "@/components/search/typewriter-search-input";
import { demoMapState } from "@/lib/maps/google-maps-loader";
import {
  getServiceDemandPoints, getServiceDemandReport, getServiceDemands,
  type ServiceDemandFilters, type ServiceDemandPincode, type ServiceDemandRow,
} from "../services/demand-service";

const { Text } = Typography;
const { RangePicker } = DatePicker;

const PAGE_SIZE = 25;
const MAP_CONTAINER: React.CSSProperties = { width: "100%", height: "100%" };
const DEFAULT_CENTER = { lat: 25.5, lng: 84.5 };
const DOT = "#dc2626";

/** Colours for text on Google's popup, which is white whatever the theme. */
const POPUP = { ink: "#1f2937", muted: "#6b7280" };

function popupChip(typed: boolean): React.CSSProperties {
  return {
    display: "inline-block",
    padding: "1px 8px",
    borderRadius: 6,
    fontSize: 12,
    fontWeight: 600,
    color: typed ? "#6b21a8" : "#374151",
    background: typed ? "#f3e8ff" : "#f3f4f6",
    border: `1px solid ${typed ? "#d8b4fe" : "#e5e7eb"}`,
  };
}

type View = "map" | "report";

/**
 * Where customers asked for Jiffit and could not have it.
 *
 * Each row is a visit to the customer app's "not available here" screen: where
 * the phone was (or which saved address was being looked at), and the pincode
 * the customer typed if they tapped Bulao. Grouped by the typed pincode, else
 * the detected one, so the office can see which pincodes to open next.
 *
 * Map shows every request as a red dot; Report is the same data as tables,
 * pincode by pincode and then request by request.
 */
export function DemandTab() {
  const [view, setView] = useState<View>("map");
  const [search, setSearch] = useState("");
  const [range, setRange] = useState<[Dayjs, Dayjs] | null>(null);
  const [page, setPage] = useState(1);

  const filters: ServiceDemandFilters = useMemo(
    () => ({
      search: search.trim() || undefined,
      from: range ? range[0].format("YYYY-MM-DD") : undefined,
      to: range ? range[1].format("YYYY-MM-DD") : undefined,
    }),
    [search, range],
  );

  const { data: report, isLoading: reportLoading } = useQuery({
    queryKey: ["service-demand-report", filters],
    queryFn: () => getServiceDemandReport(filters),
    refetchInterval: 60_000,
  });

  const summary = report?.summary;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <Row gutter={[12, 12]}>
        <Col xs={12} sm={6}>
          <Card size="small">
            <Statistic title="Requests" value={summary?.requests ?? 0} prefix={<NotificationOutlined />} />
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card size="small">
            <Statistic title="Customers" value={summary?.customers ?? 0} prefix={<TeamOutlined />} />
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card size="small">
            <Statistic title="Pincodes" value={summary?.pincodes ?? 0} prefix={<EnvironmentOutlined />} />
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card size="small">
            <Tooltip title="Requests where the customer typed a pincode and tapped Bulao">
              <Statistic
                title="Sent a pincode"
                value={summary?.typedPincode ?? 0}
                prefix={<FieldNumberOutlined />}
                valueStyle={{ color: "var(--jf-primary-text)" }}
              />
            </Tooltip>
          </Card>
        </Col>
      </Row>

      <Space wrap size={12}>
        <Segmented
          value={view}
          onChange={(value) => setView(value as View)}
          options={[
            { value: "map", label: "Map" },
            { value: "report", label: "Report" },
          ]}
        />
        <TypewriterSearchInput
          allowClear
          prefix={<SearchOutlined />}
          style={{ width: 260 }}
          phrases={["Search pincode, phone or name"]}
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />
        <RangePicker
          value={range}
          onChange={(value) => {
            setRange(value && value[0] && value[1] ? [value[0], value[1]] : null);
            setPage(1);
          }}
          allowClear
        />
      </Space>

      {view === "map" ? (
        <DemandMap filters={filters} />
      ) : (
        <DemandReport
          filters={filters}
          pincodes={report?.pincodes ?? []}
          pincodesLoading={reportLoading}
          page={page}
          onPage={setPage}
          onPickPincode={(pincode) => {
            setSearch(pincode);
            setPage(1);
          }}
        />
      )}
    </div>
  );
}

// ── Map ──────────────────────────────────────────────────────────────────────

function DemandMap({ filters }: { filters: ServiceDemandFilters }) {
  const { isLoaded, loadError } = demoMapState;
  const { data: points = [], isLoading } = useQuery({
    queryKey: ["service-demand-points", filters],
    queryFn: () => getServiceDemandPoints(filters),
    staleTime: 60_000,
  });

  const mapRef = useRef<google.maps.Map | null>(null);
  const [selected, setSelected] = useState<ServiceDemandRow | null>(null);

  const located = useMemo(
    () => points.filter((p) => p.latitude != null && p.longitude != null),
    [points],
  );

  const fit = useCallback(() => {
    const map = mapRef.current;
    if (!map || !isLoaded || located.length === 0) return;
    if (located.length === 1) {
      map.setCenter({ lat: located[0].latitude!, lng: located[0].longitude! });
      map.setZoom(13);
      return;
    }
    const bounds = new window.google.maps.LatLngBounds();
    located.forEach((p) => bounds.extend({ lat: p.latitude!, lng: p.longitude! }));
    map.fitBounds(bounds, 60);
  }, [located, isLoaded]);

  useEffect(() => {
    fit();
  }, [fit]);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <Text type="secondary" style={{ fontSize: 12 }}>
        {isLoading ? "Loading…" : `${located.length} request${located.length === 1 ? "" : "s"} on the map`}
        {" · each red dot is one customer who requested service there · click a dot for details"}
      </Text>
      <div
        style={{
          height: "calc(100vh - 360px)",
          minHeight: 460,
          borderRadius: 12,
          overflow: "hidden",
          border: "1px solid var(--jf-border)",
          position: "relative",
          background: "var(--jf-surface-muted)",
        }}
      >
        {(isLoading || !isLoaded) && !loadError && (
          <div
            style={{
              position: "absolute", inset: 0, display: "flex", alignItems: "center",
              justifyContent: "center", zIndex: 10,
              background: "color-mix(in srgb, var(--jf-surface) 75%, transparent)",
            }}
          >
            <Spin tip="Loading map…" />
          </div>
        )}
        {loadError && (
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100%", gap: 8 }}>
            <EnvironmentOutlined />
            <Text type="secondary">Failed to load Google Maps</Text>
          </div>
        )}
        {isLoaded && !isLoading && located.length === 0 && (
          <div
            style={{
              position: "absolute", inset: 0, display: "flex", alignItems: "center",
              justifyContent: "center", zIndex: 10,
              background: "color-mix(in srgb, var(--jf-surface) 88%, transparent)",
            }}
          >
            <Empty description="No demand recorded for this filter yet" />
          </div>
        )}
        {!loadError && isLoaded && (
          <GoogleMap
            mapContainerStyle={MAP_CONTAINER}
            center={DEFAULT_CENTER}
            zoom={6}
            onLoad={(map) => {
              mapRef.current = map;
              fit();
            }}
            options={{ streetViewControl: false, mapTypeControl: false, fullscreenControl: true }}
          >
            {located.map((point) => (
              <Marker
                key={point.id}
                position={{ lat: point.latitude!, lng: point.longitude! }}
                title={point.effectivePincode ?? undefined}
                icon={{
                  path: window.google.maps.SymbolPath.CIRCLE,
                  scale: 7,
                  fillColor: DOT,
                  fillOpacity: 0.85,
                  strokeColor: "#ffffff",
                  strokeWeight: 1.5,
                }}
                onClick={() => setSelected(point)}
              />
            ))}
            {selected && selected.latitude != null && selected.longitude != null && (
              <InfoWindow
                position={{ lat: selected.latitude, lng: selected.longitude }}
                onCloseClick={() => setSelected(null)}
              >
                {/*
                  Google draws the popup white in both themes, so its text is
                  coloured for white here rather than taken from the theme:
                  the dark theme's light text disappeared on it.
                */}
                <div style={{ minWidth: 200, maxWidth: 280, color: POPUP.ink }}>
                  <div style={{ fontWeight: 700, fontSize: 14 }}>
                    {selected.customerName ?? selected.phone}
                  </div>
                  <div style={{ fontSize: 12, color: POPUP.muted }}>{selected.phone}</div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 4, margin: "6px 0" }}>
                    {selected.pincode && (
                      <span style={popupChip(true)} title="Typed by the customer">
                        {selected.pincode}
                      </span>
                    )}
                    {selected.detectedPincode && selected.detectedPincode !== selected.pincode && (
                      <span style={popupChip(false)} title="Where their location resolved to">
                        {selected.detectedPincode} · location
                      </span>
                    )}
                  </div>
                  {selected.address && (
                    <div style={{ fontSize: 12, lineHeight: 1.45 }}>{selected.address}</div>
                  )}
                  <div style={{ fontSize: 11, marginTop: 4, color: POPUP.muted }}>
                    {dayjs(selected.updatedAt).format("DD MMM YYYY, hh:mm A")}
                  </div>
                </div>
              </InfoWindow>
            )}
          </GoogleMap>
        )}
      </div>
    </div>
  );
}

function PincodeTags({ row }: { row: ServiceDemandRow }) {
  return (
    <Space size={4} wrap>
      {row.pincode ? (
        <Tooltip title="Typed by the customer">
          <Tag color="purple">{row.pincode}</Tag>
        </Tooltip>
      ) : null}
      {row.detectedPincode && row.detectedPincode !== row.pincode ? (
        <Tooltip title="Where their location resolved to">
          <Tag>{row.detectedPincode} · location</Tag>
        </Tooltip>
      ) : null}
      {!row.pincode && !row.detectedPincode ? <Text type="secondary">—</Text> : null}
    </Space>
  );
}

// ── Report ───────────────────────────────────────────────────────────────────

function DemandReport({
  filters, pincodes, pincodesLoading, page, onPage, onPickPincode,
}: {
  filters: ServiceDemandFilters;
  pincodes: ServiceDemandPincode[];
  pincodesLoading: boolean;
  page: number;
  onPage: (page: number) => void;
  onPickPincode: (pincode: string) => void;
}) {
  const { data, isLoading } = useQuery({
    queryKey: ["service-demands", filters, page],
    queryFn: () => getServiceDemands({ ...filters, page, limit: PAGE_SIZE }),
    refetchInterval: 60_000,
  });

  const pincodeColumns: TableProps<ServiceDemandPincode>["columns"] = [
    {
      title: "Pincode",
      key: "pincode",
      render: (_, row) =>
        row.pincode ? (
          <Tooltip title="Show only this pincode">
            <a onClick={() => onPickPincode(row.pincode!)}>
              <Text strong>{row.pincode}</Text>
            </a>
          </Tooltip>
        ) : (
          <Text type="secondary">Unknown</Text>
        ),
    },
    {
      title: "Area",
      key: "area",
      render: (_, row) => [row.locality, row.state].filter(Boolean).join(", ") || "—",
    },
    { title: "Requests", dataIndex: "requests", key: "requests", align: "right", sorter: (a, b) => a.requests - b.requests, defaultSortOrder: "descend" },
    { title: "Customers", dataIndex: "customers", key: "customers", align: "right", sorter: (a, b) => a.customers - b.customers },
    {
      title: "Sent pincode",
      dataIndex: "typedPincode",
      key: "typedPincode",
      align: "right",
      sorter: (a, b) => a.typedPincode - b.typedPincode,
    },
    {
      title: "First asked",
      dataIndex: "firstAt",
      key: "firstAt",
      render: (value: string) => dayjs(value).format("DD MMM YYYY"),
    },
    {
      title: "Latest",
      dataIndex: "lastAt",
      key: "lastAt",
      render: (value: string) => dayjs(value).format("DD MMM YYYY"),
      sorter: (a, b) => dayjs(a.lastAt).valueOf() - dayjs(b.lastAt).valueOf(),
    },
  ];

  const requestColumns: TableProps<ServiceDemandRow>["columns"] = [
    {
      title: "Customer",
      key: "customer",
      render: (_, row) => (
        <Space direction="vertical" size={0}>
          <Text strong>{row.customerName ?? row.phone}</Text>
          <Text type="secondary" style={{ fontSize: 12 }}>{row.phone}</Text>
        </Space>
      ),
    },
    { title: "Pincode", key: "pincode", render: (_, row) => <PincodeTags row={row} /> },
    {
      title: "Address",
      dataIndex: "address",
      key: "address",
      render: (value: string | null) => value ?? <Text type="secondary">—</Text>,
    },
    {
      // One row per customer per place; coming back adds a visit, not a row.
      title: "Visits",
      dataIndex: "visitCount",
      key: "visitCount",
      align: "right",
      render: (value?: number) => value ?? 1,
    },
    {
      title: "Last seen",
      dataIndex: "updatedAt",
      key: "updatedAt",
      render: (value: string) => dayjs(value).format("DD MMM YYYY, hh:mm A"),
    },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <Card size="small" title="Demand by pincode">
        <DataTable<ServiceDemandPincode>
          rowKey={(row) => row.pincode ?? "unknown"}
          size="small"
          loading={pincodesLoading}
          dataSource={pincodes}
          columns={pincodeColumns}
          locale={{ emptyText: <Empty description="No demand recorded yet" /> }}
          pagination={{ pageSize: 20, showSizeChanger: false, hideOnSinglePage: true }}
        />
      </Card>

      <Card size="small" title="Every request">
        <DataTable<ServiceDemandRow>
          rowKey="id"
          size="small"
          loading={isLoading}
          dataSource={data?.data ?? []}
          columns={requestColumns}
          locale={{ emptyText: <Empty description="No demand recorded yet" /> }}
          pagination={{
            current: page,
            pageSize: PAGE_SIZE,
            total: data?.pagination.total ?? 0,
            onChange: onPage,
            showSizeChanger: false,
            showTotal: (total) => `${total} requests`,
          }}
        />
      </Card>
    </div>
  );
}
