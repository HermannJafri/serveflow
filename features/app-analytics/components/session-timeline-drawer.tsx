"use client";

import { useQuery } from "@tanstack/react-query";
import { Alert, Card, Descriptions, Drawer, Space, Table, Tag, Tooltip, Typography } from "antd";
import { ClockCircleOutlined } from "@ant-design/icons";
import type { CsvColumn } from "@/lib/utils/csv";
import { formatClock, formatDateTimeIst, formatDuration, formatTimeIst } from "../lib/format";
import { eventLabel, exitTypeLabel, screenLabel } from "../lib/labels";
import { propertiesSummary, timePerScreen } from "../lib/session-timeline";
import { appAnalyticsService } from "../services/app-analytics-service";
import type { SessionRow, TimelineEvent } from "../types";
import { CustomerCell, customerName } from "./customer-cell";
import { ExportCsvButton } from "./export-csv-button";
import { QueryState } from "./query-state";

const { Text } = Typography;

export function customerLabel(session: Pick<SessionRow, "customer" | "customerId">): string {
  return customerName(session.customer);
}

interface Props {
  sessionId: string | null;
  onClose: () => void;
}

export function SessionTimelineDrawer({ sessionId, onClose }: Props) {
  const query = useQuery({
    queryKey: ["app-analytics", "session", sessionId],
    queryFn: () => appAnalyticsService.sessionTimeline(sessionId!),
    enabled: sessionId !== null,
  });

  return (
    <Drawer open={sessionId !== null} onClose={onClose} size={860} title="Session timeline" destroyOnHidden>
      <QueryState query={query}>
        {({ session, timeline }) => {
          const start = timeline.length ? new Date(timeline[0].at).getTime() : 0;
          const csvColumns: CsvColumn<TimelineEvent>[] = [
            { header: "Time (IST)", value: (e) => formatDateTimeIst(e.at) },
            { header: "Since start", value: (e) => formatClock(new Date(e.at).getTime() - start) },
            { header: "Event", value: (e) => eventLabel(e.eventName) },
            { header: "Screen", value: (e) => (e.screenName ? screenLabel(e.screenName) : "") },
            { header: "Time on screen", value: (e) => (e.durationMs === null ? "" : formatClock(e.durationMs)) },
            { header: "Left by", value: (e) => (e.exitType ? exitTypeLabel(e.exitType) : "") },
            { header: "Details", value: (e) => propertiesSummary(e.properties) },
            { header: "From", value: (e) => e.source },
          ];
          const perScreen = timePerScreen(timeline);
          return (
            <Space direction="vertical" size={16} style={{ width: "100%" }}>
              {session && (
                <Descriptions size="small" column={2} bordered>
                  <Descriptions.Item label="Customer"><CustomerCell customer={session.customer} /></Descriptions.Item>
                  <Descriptions.Item label="Platform">{session.platform} {session.appVersion ?? ""}</Descriptions.Item>
                  <Descriptions.Item label="Started">{formatDateTimeIst(session.startedAt)}</Descriptions.Item>
                  <Descriptions.Item label="Length">{formatDuration(session.durationMs)}</Descriptions.Item>
                  <Descriptions.Item label="Entry → exit">{screenLabel(session.entryScreen)} → {screenLabel(session.exitScreen)}</Descriptions.Item>
                  <Descriptions.Item label="Outcome">
                    {session.converted ? <Tag color="success">Booked</Tag> : session.reachedPayment ? <Tag color="warning">Reached payment</Tag> : session.reachedCheckout ? <Tag color="warning">Reached checkout</Tag> : <Tag>Browsing</Tag>}
                  </Descriptions.Item>
                </Descriptions>
              )}
              {!session && <Alert type="info" showIcon message="This session has not been summarised yet; the events below are all there is so far." />}

              {perScreen.length > 0 && (
                <Card size="small" title="Time per screen">
                  <Table
                    size="small"
                    rowKey="screen"
                    pagination={false}
                    dataSource={perScreen}
                    columns={[
                      { title: "Screen", dataIndex: "screen", render: (s: string) => screenLabel(s) },
                      { title: "Visits", dataIndex: "visits", align: "right" },
                      { title: "Total time", dataIndex: "totalMs", align: "right", render: (ms: number) => formatClock(ms) },
                    ]}
                  />
                </Card>
              )}

              <Card
                size="small"
                title={`Every event (${timeline.length})`}
                extra={<ExportCsvButton filename={`app-analytics-session-${sessionId?.slice(0, 8) ?? ""}`} columns={csvColumns} rows={timeline} />}
              >
                <Table<TimelineEvent>
                  size="small"
                  rowKey={(e) => `${e.at}-${e.eventName}-${e.screenName}-${e.durationMs}`}
                  pagination={false}
                  dataSource={timeline}
                  scroll={{ x: "max-content", y: 480 }}
                  columns={[
                    { title: "Time (IST)", key: "at", width: 100, render: (_, e) => formatTimeIst(e.at) },
                    {
                      title: "Since start", key: "since", width: 90, align: "right",
                      render: (_, e) => formatClock(new Date(e.at).getTime() - start),
                    },
                    {
                      title: "Event", key: "event",
                      render: (_, e) => (
                        <Space size={4}>
                          {eventLabel(e.eventName)}
                          {e.source === "SERVER" && <Tag color="blue" style={{ marginInlineEnd: 0 }}>server</Tag>}
                          {e.timeClamped && (
                            <Tooltip title="The phone's clock was off, so this time was adjusted."><ClockCircleOutlined /></Tooltip>
                          )}
                        </Space>
                      ),
                    },
                    { title: "Screen", key: "screen", render: (_, e) => (e.screenName ? screenLabel(e.screenName) : "—") },
                    { title: "Time on screen", key: "dur", align: "right", render: (_, e) => (e.durationMs === null ? "" : formatClock(e.durationMs)) },
                    { title: "Left by", key: "exit", render: (_, e) => (e.exitType ? exitTypeLabel(e.exitType) : "") },
                    { title: "Details", key: "props", render: (_, e) => <Text type="secondary" style={{ fontSize: 12 }}>{propertiesSummary(e.properties)}</Text> },
                  ]}
                />
              </Card>
            </Space>
          );
        }}
      </QueryState>
    </Drawer>
  );
}
