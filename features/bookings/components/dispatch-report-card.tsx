"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Alert, Button, Card, Collapse, Descriptions, Empty, Skeleton, Space, Table, Tag, Timeline, Typography } from "antd";
import { FileSearchOutlined, ReloadOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { getApiErrorMessage } from "@/lib/utils/errors";
import { getDispatchReport, type DispatchReport } from "../services/bookings-service";

const { Text } = Typography;

const time = (value?: string | null) => (value ? dayjs(value).format("DD MMM, h:mm:ss A") : "—");
const short = (value?: string | null) => (value ? dayjs(value).format("h:mm A") : "—");

const KIND: Record<string, { label: string; color: string }> = {
  WAITING: { label: "Waiting for its time", color: "blue" },
  NO_FREE_HERO: { label: "Due, nobody free", color: "orange" },
  OFFERED: { label: "Offered", color: "purple" },
  NOT_OFFERED: { label: "Offer could not go out", color: "orange" },
  GAVE_UP: { label: "Gave up", color: "red" },
  WAITING_FOR_PAYMENT: { label: "Waiting for payment", color: "gold" },
  NO_MAP_PIN: { label: "No map pin", color: "red" },
};

const OFFER_COLOR: Record<string, string> = {
  ACCEPTED: "success", REJECTED: "error", EXPIRED: "warning", CANCELLED: "default", DELIVERED: "processing", PENDING: "processing",
};

/**
 * Why this booking did or did not get a hero, from the moment it was made to
 * the moment it was given up — for the super admin only. Loaded when opened.
 */
export function DispatchReportCard({ bookingId }: { bookingId: number }) {
  const [open, setOpen] = useState(false);
  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: ["dispatch-report", bookingId],
    queryFn: () => getDispatchReport(bookingId),
    enabled: open,
    staleTime: 30_000,
  });

  return (
    <Card
      size="small"
      title={<Space><FileSearchOutlined /><span>Dispatch report</span><Tag color="red">super admin</Tag></Space>}
      extra={
        open ? (
          <Button size="small" icon={<ReloadOutlined />} loading={isFetching} onClick={() => void refetch()}>
            Refresh
          </Button>
        ) : (
          <Button size="small" type="primary" ghost onClick={() => setOpen(true)}>
            Why this booking got (or did not get) a hero
          </Button>
        )
      }
      styles={{ body: open ? undefined : { display: "none" } }}
    >
      {open && (
        isLoading ? (
          <Skeleton active paragraph={{ rows: 6 }} />
        ) : isError ? (
          <Alert type="error" showIcon message={getApiErrorMessage(error, "Could not load the dispatch report")} />
        ) : data ? (
          <ReportBody report={data} />
        ) : null
      )}
    </Card>
  );
}

function ReportBody({ report }: { report: DispatchReport }) {
  const { creation, settings } = report;
  return (
    <Space direction="vertical" size={16} style={{ width: "100%" }}>
      {report.findings.length > 0 && (
        <Alert
          type={report.dispatch?.dispatchState === "ESCALATED" ? "error" : "info"}
          showIcon
          message="What happened"
          description={
            <ul style={{ margin: 0, paddingInlineStart: 18 }}>
              {report.findings.map((line) => <li key={line}>{line}</li>)}
            </ul>
          }
        />
      )}

      <Descriptions size="small" column={2} bordered title="How it was booked">
        <Descriptions.Item label="Booked by">{creation.by ?? "—"}</Descriptions.Item>
        <Descriptions.Item label="When">{time(creation.at)}</Descriptions.Item>
        <Descriptions.Item label="Channel">{creation.channel}</Descriptions.Item>
        <Descriptions.Item label="Ahead of the slot">
          {creation.leadMinutes == null ? "—" : creation.leadMinutes >= 120 ? `${Math.round(creation.leadMinutes / 60)} h` : `${creation.leadMinutes} min`}
        </Descriptions.Item>
        <Descriptions.Item label="How the time was chosen" span={2}>
          <Text strong={creation.slotSource === "HAND"} type={creation.slotSource === "HAND" ? "warning" : undefined}>
            {creation.slotSourceLabel}
          </Text>
          {creation.gridSaid && (
            <Text type="secondary">
              {" "}· the slot showed {creation.gridSaid.heroesAvailable ?? "?"} of {creation.gridSaid.heroPool} heroes free
              {creation.gridSaid.heroesNeeded ? `, job needs ${creation.gridSaid.heroesNeeded}` : ""}
            </Text>
          )}
        </Descriptions.Item>
      </Descriptions>

      <div>
        <Text strong>Offers</Text>
        {report.offers.length === 0 ? (
          <div><Text type="secondary">No offer was made to any hero.</Text></div>
        ) : (
          <Table
            size="small"
            pagination={false}
            rowKey={(row) => `${row.sentAt}-${row.hero}`}
            dataSource={report.offers}
            style={{ marginTop: 6 }}
            scroll={{ x: true }}
            columns={[
              { title: "Hero", dataIndex: "hero", render: (v: string | null, row) => <Space size={4}>{v ?? "—"}{row.role !== "PRIMARY" && <Tag>{row.role}</Tag>}</Space> },
              { title: "Sent", dataIndex: "sentAt", render: short },
              { title: "On phone", dataIndex: "deliveredAt", render: (v: string | null) => (v ? short(v) : <Text type="danger">never</Text>) },
              { title: "Ended", dataIndex: "endedAt", render: short },
              { title: "Result", dataIndex: "outcome", render: (v: string, row) => <Tag color={OFFER_COLOR[row.status] ?? "default"}>{v}</Tag> },
              { title: "Away", render: (_: unknown, row) => (row.travelMinutes != null ? `${row.travelMinutes} min${row.distanceKm != null ? ` · ${row.distanceKm} km` : ""}` : "—") },
              { title: "Measured from", dataIndex: "measuredFrom", render: (v: string | null) => <Text type="secondary" style={{ fontSize: 12 }}>{v?.replaceAll("_", " ").toLowerCase() ?? "—"}</Text> },
            ]}
          />
        )}
      </div>

      <div>
        <Text strong>What the engine saw</Text>
        {report.journal.length === 0 ? (
          <div>
            <Text type="secondary">
              Nothing recorded for this booking. The engine keeps this from now on; for older bookings the heroes of that day below show what held them.
            </Text>
          </div>
        ) : (
          <Timeline
            style={{ marginTop: 10 }}
            items={report.journal.map((event) => ({
              color: KIND[event.kind]?.color ?? "gray",
              children: (
                <div>
                  <Space size={6} wrap>
                    <Text strong>{short(event.at)}</Text>
                    <Tag color={KIND[event.kind]?.color}>{KIND[event.kind]?.label ?? event.kind}</Tag>
                    {event.onDuty != null && <Text type="secondary">{event.onDuty} on duty · {event.free ?? 0} free</Text>}
                    {event.offeredHeroName && <Text>→ {event.offeredHeroName}{event.travelMinutes != null ? ` (${event.travelMinutes} min away)` : ""}</Text>}
                    {event.kind === "WAITING" && event.releaseAt && <Text type="secondary">offer due {short(event.releaseAt)}</Text>}
                  </Space>
                  {event.note && <div><Text type="secondary">{event.note}</Text></div>}
                  {(event.candidates.length > 0 || event.excluded.length > 0) && (
                    <Collapse
                      ghost
                      size="small"
                      items={[{
                        key: "who",
                        label: <Text type="secondary" style={{ fontSize: 12 }}>Who was free, and why the others were not</Text>,
                        children: (
                          <ul style={{ margin: 0, paddingInlineStart: 18 }}>
                            {event.candidates.map((c) => (
                              <li key={`c-${c.heroId}`}><Text type="success">{c.name ?? `Hero #${c.heroId}`}</Text> — free, about {c.travelMinutes} min away</li>
                            ))}
                            {event.excluded.map((row) => (
                              <li key={`x-${row.heroId}`}>
                                <Text>{row.name ?? `Hero #${row.heroId}`}</Text> — {row.reason}
                                {row.job && (
                                  <Text type="secondary"> ({row.job.bookingNo}, {row.job.status.replaceAll("_", " ").toLowerCase()}, {row.job.from}–{row.job.to})</Text>
                                )}
                              </li>
                            ))}
                          </ul>
                        ),
                      }]}
                    />
                  )}
                </div>
              ),
            }))}
          />
        )}
      </div>

      <div>
        <Text strong>{report.booking.city ?? "City"} heroes that day</Text>
        <Text type="secondary" style={{ display: "block", fontSize: 12 }}>
          Everyone who punched in, and the jobs they had in the two hours around this slot — rebuilt from the bookings, so it works for any booking.
        </Text>
        {report.heroesThatDay.length === 0 ? (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No hero punched in that day" />
        ) : (
          <Table
            size="small"
            pagination={false}
            rowKey="heroId"
            dataSource={report.heroesThatDay}
            style={{ marginTop: 6 }}
            scroll={{ x: true }}
            columns={[
              { title: "Hero", dataIndex: "name", render: (v: string | null) => v ?? "—" },
              { title: "Punched in", dataIndex: "checkedInAt", render: (v: string | null) => v ?? "—" },
              { title: "Trained", dataIndex: "hasSkills", render: (v: boolean) => (v ? <Tag color="green">yes</Tag> : <Tag>no</Tag>) },
              {
                title: "Jobs around the slot",
                dataIndex: "jobs",
                render: (jobs: DispatchReport["heroesThatDay"][number]["jobs"]) =>
                  jobs.length === 0 ? (
                    <Text type="success">free</Text>
                  ) : (
                    <Space direction="vertical" size={2}>
                      {jobs.map((job) => (
                        <span key={job.bookingId}>
                          <Text>{job.bookingNo}</Text>{" "}
                          <Text type="secondary">{job.from}–{job.to} · {job.role === "LEAD" ? "lead" : "team"}</Text>{" "}
                          <Tag color={job.stuck ? "red" : "default"}>{job.status.replaceAll("_", " ").toLowerCase()}{job.stuck ? " · stuck" : ""}</Tag>
                        </span>
                      ))}
                    </Space>
                  ),
              },
            ]}
          />
        )}
      </div>

      {report.dispatchHistory.length > 0 && (
        <div>
          <Text strong>Assignment history</Text>
          <Timeline
            style={{ marginTop: 10 }}
            items={report.dispatchHistory.map((row) => ({
              children: (
                <div>
                  <Text strong>{short(row.at)}</Text> <Text type="secondary">{row.who}</Text>{" "}
                  <Tag>{row.code ?? row.to}</Tag>
                  {row.text && <div><Text type="secondary">{row.text}</Text></div>}
                </div>
              ),
            }))}
          />
        </div>
      )}

      <Text type="secondary" style={{ fontSize: 12 }}>
        Rules in force now: automatic assignment {settings.enabled ? "on" : "off"} · offer rings {settings.acceptSeconds} s ·
        never offered more than {settings.maxLeadMinutes} min ahead · keeps trying {settings.lateGraceMinutes} min past the slot ·
        a hero who let it ring out is not asked again for {settings.retryPauseMinutes} min.
      </Text>
    </Space>
  );
}
