"use client";

import { Alert, Badge, Card, Col, Empty, Row, Skeleton, Statistic, Table, Tag, Typography } from "antd";
import { useAnalyticsLive, type LiveStatus } from "../hooks/use-analytics-live";
import { useChartColors } from "../hooks/use-chart-colors";
import { formatNumber, formatTimeIst } from "../lib/format";
import { eventLabel, screenLabel } from "../lib/labels";
import type { LiveSnapshot } from "../types";

const { Text } = Typography;

const STATUS: Record<LiveStatus, { color: "success" | "processing" | "warning" | "error"; text: string }> = {
  live: { color: "success", text: "Live" },
  connecting: { color: "processing", text: "Connecting…" },
  polling: { color: "warning", text: "Live feed is down, refreshing every 10 seconds" },
  denied: { color: "error", text: "No access to the live feed" },
};

function ByScreen({ rows, color }: { rows: LiveSnapshot["byScreen"]; color: string }) {
  if (rows.length === 0) return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Nobody is in the app right now" />;
  const max = Math.max(...rows.map((row) => row.users), 1);
  return (
    <div style={{ display: "grid", gap: 10 }}>
      {rows.map((row) => (
        <div key={row.screen}>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}>
            <span>{screenLabel(row.screen)}</span>
            <Text strong>{formatNumber(row.users)}</Text>
          </div>
          <div style={{ height: 8, borderRadius: 4, background: "rgba(127,127,127,0.15)", overflow: "hidden" }}>
            <div style={{ width: `${(row.users / max) * 100}%`, height: "100%", background: color, borderRadius: 4 }} />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Who is in the app right now. The feed carries no customer identity. */
export function LiveTab() {
  const colors = useChartColors();
  const { snapshot, status, loading } = useAnalyticsLive(true);
  const badge = STATUS[status];

  return (
    <div>
      <div style={{ marginBottom: 12 }}>
        <Badge status={badge.color} text={badge.text} />
        {snapshot && (
          <Text type="secondary" style={{ marginLeft: 12, fontSize: 12.5 }}>
            Anyone who sent something in the last {snapshot.windowMinutes} minutes counts as active · updated {formatTimeIst(snapshot.at)}
          </Text>
        )}
      </div>

      {status === "denied" && (
        <Alert type="error" showIcon style={{ marginBottom: 12 }} message="You do not have access to the live feed." />
      )}

      {!snapshot && loading ? (
        <Skeleton active paragraph={{ rows: 8 }} />
      ) : !snapshot ? (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No live data yet" />
      ) : (
        <>
          <Row gutter={[16, 16]}>
            <Col xs={24} sm={8}><Card size="small"><Statistic title="Active users" value={snapshot.activeUsers} /></Card></Col>
            <Col xs={12} sm={8}><Card size="small"><Statistic title="In checkout" value={snapshot.inCheckout} /></Card></Col>
            <Col xs={12} sm={8}><Card size="small"><Statistic title="In payment" value={snapshot.inPayment} /></Card></Col>
          </Row>
          <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
            <Col xs={24} lg={10}>
              <Card size="small" title="Users per screen"><ByScreen rows={snapshot.byScreen} color={colors.primary} /></Card>
            </Col>
            <Col xs={24} lg={14}>
              <Card size="small" title={`Latest activity (${snapshot.recentEvents.length})`}>
                <Table
                  size="small"
                  rowKey="id"
                  pagination={false}
                  dataSource={snapshot.recentEvents}
                  scroll={{ y: 420, x: "max-content" }}
                  locale={{ emptyText: "No activity yet" }}
                  columns={[
                    { title: "Time (IST)", dataIndex: "at", width: 100, render: (at: string) => formatTimeIst(at) },
                    { title: "Event", dataIndex: "eventName", render: (name: string) => eventLabel(name) },
                    { title: "Screen", dataIndex: "screenName", render: (screen: string | null) => (screen ? screenLabel(screen) : "—") },
                    { title: "Platform", dataIndex: "platform", width: 100, render: (platform: string) => <Tag>{platform}</Tag> },
                  ]}
                />
              </Card>
            </Col>
          </Row>
        </>
      )}
    </div>
  );
}
