"use client";

import { useMemo, useState } from "react";
import { DataTable } from "@/components/shared/data-table";
import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Avatar,
  Button,
  Card,
  Col,
  DatePicker,
  Drawer,
  Empty,
  Input,
  Progress,
  Row,
  Select,
  Space,
  Spin,
  Table,
  Tag,
  Typography,
  type TableProps,
} from "antd";
import {
  ClockCircleOutlined,
  ExclamationCircleOutlined,
  GiftOutlined,
  RiseOutlined,
  ThunderboltOutlined,
  UserOutlined,
} from "@ant-design/icons";
import dayjs, { type Dayjs } from "dayjs";
import apiClient from "@/services/api/client";
import {
  getHeroMoneyLedger,
  listHeroPerformance,
  type HeroMoneyEntry,
  type HeroPerformanceIssue,
  type HeroPerformanceRecord,
} from "../services/hero-performance-service";

const { RangePicker } = DatePicker;
const { Text, Title } = Typography;

interface StateRow { id: number; name: string }
interface HubRow { id: number; name: string; cityId: number; city?: { stateId: number } }

const ISSUE_COLOR: Record<string, string> = {
  LATE_ARRIVAL: "orange",
  OVERTIME: "red",
  REJECTED: "volcano",
  NO_RESPONSE: "gold",
  PENALTY: "red",
};

export function HeroPerformanceView() {
  const [range, setRange] = useState<[Dayjs, Dayjs]>(() => [dayjs().startOf("month"), dayjs().endOf("day")]);
  const [stateFilter, setStateFilter] = useState<number | undefined>();
  const [hubFilter, setHubFilter] = useState<number | undefined>();
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<HeroPerformanceRecord | null>(null);
  const [fromDate, toDate] = range;

  const { data: states = [] } = useQuery({
    queryKey: ["states-active"],
    queryFn: () => apiClient.get<{ data: StateRow[] }>("/geography/states", { params: { active: "true" } }).then((r) => r.data.data),
  });
  const { data: hubs = [] } = useQuery({
    queryKey: ["hubs-active"],
    queryFn: () => apiClient.get<{ data: HubRow[] }>("/geography/hubs", { params: { active: "true" } }).then((r) => r.data.data),
  });

  const { data, isLoading } = useQuery({
    queryKey: [
      "hero-performance",
      fromDate.format("YYYY-MM-DD"),
      toDate.format("YYYY-MM-DD"),
      hubFilter,
    ],
    queryFn: () => listHeroPerformance({
      fromDate: fromDate.format("YYYY-MM-DD"),
      toDate: toDate.format("YYYY-MM-DD"),
      hubId: hubFilter,
      limit: 500,
    }),
  });

  const hubsForState = useMemo(() => {
    if (!stateFilter) return hubs;
    return hubs.filter((h) => h.city?.stateId === stateFilter);
  }, [hubs, stateFilter]);

  const records = useMemo(() => {
    const all = data?.records ?? [];
    const needle = search.trim().toLowerCase();
    return all.filter((r) => {
      if (stateFilter && r.hero.city?.stateId !== stateFilter) return false;
      if (needle && !`${r.hero.name ?? ""} ${r.hero.phone}`.toLowerCase().includes(needle)) return false;
      return true;
    });
  }, [data, stateFilter, search]);

  const summary = useMemo(() => {
    const avgScore = records.length
      ? Math.round(records.reduce((acc, r) => acc + r.overallScore, 0) / records.length)
      : 0;
    return records.reduce(
      (acc, r) => {
        acc.heroes += 1;
        acc.assigned += r.booking.assignedCount;
        acc.completed += r.booking.completedCount;
        acc.lateArrivals += r.timing.lateArrivalCount;
        acc.overtime += r.timing.overtimeCount;
        acc.penalties += r.money.penaltiesTotal;
        // The same figure each row shows as "incentives": bonuses, with commission kept apart.
        acc.incentives += r.money.bonusTotal ?? r.money.incentivesTotal;
        acc.commission += r.money.commissionTotal ?? 0;
        return acc;
      },
      { heroes: 0, avgScore, assigned: 0, completed: 0, lateArrivals: 0, overtime: 0, penalties: 0, incentives: 0, commission: 0 },
    );
  }, [records]);

  const columns: TableProps<HeroPerformanceRecord>["columns"] = [
    {
      title: "Hero",
      fixed: "left",
      width: 250,
      render: (_, r) => (
        <Space>
          <Avatar size={38} src={r.hero.profilePhotoUrl ?? undefined} icon={<UserOutlined />} />
          <div>
            <Text strong>{r.hero.name ?? `Hero #${r.hero.id}`}</Text>
            <div><Text type="secondary" style={{ fontSize: 12 }}>{r.hero.phone}</Text></div>
            <div><Text type="secondary" style={{ fontSize: 11 }}>{r.hero.hub?.name ?? "No hub"}</Text></div>
          </div>
        </Space>
      ),
    },
    {
      title: "Score",
      width: 150,
      sorter: (a, b) => a.overallScore - b.overallScore,
      render: (_, r) => (
        <Space direction="vertical" size={2}>
          <Progress
            percent={r.overallScore}
            size="small"
            status={r.overallScore < 60 ? "exception" : "active"}
            strokeColor={scoreColor(r.overallScore)}
          />
          <Tag color={tagColor(r.overallScore)}>{r.grade}</Tag>
        </Space>
      ),
    },
    {
      title: "Acceptance",
      width: 135,
      render: (_, r) => (
        <MetricText
          main={`${Math.round(r.booking.acceptanceRate * 100)}%`}
          sub={`${r.booking.acceptedCount}/${r.booking.assignedCount} accepted`}
        />
      ),
    },
    {
      title: "Late Arrival",
      width: 130,
      render: (_, r) => (
        <MetricText
          main={String(r.timing.lateArrivalCount)}
          sub={r.timing.avgArrivalDelayMinutes ? `${r.timing.avgArrivalDelayMinutes} min avg` : "On time"}
          danger={r.timing.lateArrivalCount > 0}
        />
      ),
    },
    {
      title: "Overtime",
      width: 120,
      render: (_, r) => (
        <MetricText
          main={String(r.timing.overtimeCount)}
          sub={r.timing.avgOvertimeMinutes ? `${r.timing.avgOvertimeMinutes} min avg` : "Within slot"}
          danger={r.timing.overtimeCount > 0}
        />
      ),
    },
    {
      title: "Attendance",
      width: 150,
      render: (_, r) => (
        <MetricText
          main={`${formatDays(r.attendance.paidDays)}/${r.attendance.elapsedDays}`}
          sub={`${r.attendance.fullDays} full · ${r.attendance.halfDays} half · ${r.attendance.absentDays} absent`}
          danger={r.attendance.absentDays > 0}
        />
      ),
    },
    {
      title: "Money Impact",
      width: 210,
      render: (_, r) => (
        <Space direction="vertical" size={2}>
          {(r.money.commissionTotal ?? 0) > 0 && (
            <Text style={{ color: "var(--jf-success)", fontWeight: 700 }}>+₹{formatMoney(r.money.commissionTotal ?? 0)} <Text type="secondary" style={{ fontSize: 11, fontWeight: 400 }}>commission</Text></Text>
          )}
          <Text style={{ color: "var(--jf-success)", fontWeight: 700 }}>
            +₹{formatMoney(r.money.bonusTotal ?? r.money.incentivesTotal)} <Text type="secondary" style={{ fontSize: 11, fontWeight: 400 }}>incentives</Text>
          </Text>
          <Text style={{ color: "var(--jf-danger)", fontWeight: 700 }}>
            -₹{formatMoney(r.money.penaltiesTotal)} <Text type="secondary" style={{ fontSize: 11, fontWeight: 400 }}>penalties</Text>
          </Text>
        </Space>
      ),
    },
    {
      title: "",
      fixed: "right",
      width: 120,
      render: (_, r) => (
        <Button size="small" onClick={() => setSelected(r)}>
          Details
        </Button>
      ),
    },
  ];

  return (
    <div>
      <Card size="small" style={{ marginBottom: 16 }}>
        <Row gutter={12} align="middle">
          <Col><Text type="secondary" style={{ fontSize: 12 }}>Filters:</Text></Col>
          <Col>
            <RangePicker
              value={range}
              onChange={(v) => v && v[0] && v[1] && setRange([v[0], v[1]])}
              format="DD MMM YYYY"
              allowClear={false}
            />
          </Col>
          <Col>
            <Select
              placeholder="State"
              allowClear
              style={{ width: 160 }}
              value={stateFilter}
              onChange={(v) => { setStateFilter(v); setHubFilter(undefined); }}
              options={states.map((s) => ({ value: s.id, label: s.name }))}
            />
          </Col>
          <Col>
            <Select
              placeholder="Hub"
              allowClear
              style={{ width: 210 }}
              value={hubFilter}
              onChange={setHubFilter}
              options={hubsForState.map((h) => ({ value: h.id, label: h.name }))}
            />
          </Col>
          <Col flex={1} />
          <Col>
            <Input.Search
              allowClear
              placeholder="Search by name or phone"
              style={{ width: 240 }}
              onChange={(e) => setSearch(e.target.value)}
            />
          </Col>
        </Row>
      </Card>

      <div style={{ display: "flex", gap: 12, marginBottom: 16, flexWrap: "wrap" }}>
        <SummaryCard label="Heroes" value={summary.heroes} icon={<UserOutlined />} />
        <SummaryCard label="Avg score" value={summary.avgScore} suffix="/100" icon={<RiseOutlined />} accent={scoreColor(summary.avgScore)} />
        <SummaryCard label="Bookings done" value={summary.completed} sub={`${summary.assigned} assigned`} icon={<ThunderboltOutlined />} />
        <SummaryCard label="Late / overtime" value={`${summary.lateArrivals}/${summary.overtime}`} icon={<ClockCircleOutlined />} accent="#f59e0b" />
        <SummaryCard
          label="Incentives"
          value={`₹${formatMoney(summary.incentives)}`}
          sub={summary.commission > 0 ? `+₹${formatMoney(summary.commission)} commission` : undefined}
          icon={<GiftOutlined />}
          accent="#16a34a"
        />
        <SummaryCard label="Penalties" value={`₹${formatMoney(summary.penalties)}`} icon={<ExclamationCircleOutlined />} accent="#dc2626" />
      </div>

      <Card styles={{ body: { padding: 0 } }}>
        {isLoading ? (
          <div style={{ display: "flex", justifyContent: "center", padding: 60 }}><Spin size="large" /></div>
        ) : records.length === 0 ? (
          <div style={{ padding: 42 }}><Empty description="No hero performance data for this filter" /></div>
        ) : (
          <DataTable<HeroPerformanceRecord>
            rowKey={(r) => r.hero.id}
            dataSource={records}
            columns={columns}
            pagination={{ pageSize: 20, showSizeChanger: false }}
            size="middle"
            scroll={{ x: 1080, y: "calc(100vh - 430px)" }}
            sticky
          />
        )}
      </Card>

      <PerformanceDrawer record={selected} onClose={() => setSelected(null)} />
    </div>
  );
}

function MetricText({ main, sub, danger = false }: { main: string; sub: string; danger?: boolean }) {
  return (
    <Space direction="vertical" size={2}>
      <Text strong style={{ color: danger ? "#dc2626" : undefined }}>{main}</Text>
      <Text type="secondary" style={{ fontSize: 11 }}>{sub}</Text>
    </Space>
  );
}

function SummaryCard({
  label,
  value,
  suffix,
  sub,
  icon,
  accent = "#803BA3",
}: {
  label: string;
  value: number | string;
  suffix?: string;
  sub?: string;
  icon: ReactNode;
  accent?: string;
}) {
  return (
    <Card size="small" style={{ minWidth: 155 }}>
      <Space>
        <span style={{ color: accent, fontSize: 20 }}>{icon}</span>
        <div>
          <Text type="secondary" style={{ fontSize: 11 }}>{label}</Text>
          <div>
            <Text strong style={{ fontSize: 22, color: accent }}>{value}</Text>
            {suffix && <Text type="secondary">{suffix}</Text>}
          </div>
          {sub && <Text type="secondary" style={{ fontSize: 11 }}>{sub}</Text>}
        </div>
      </Space>
    </Card>
  );
}

const LEDGER_TAG: Record<HeroMoneyEntry["kind"], { label: string; color: string }> = {
  COMMISSION: { label: "Commission", color: "blue" },
  INCENTIVE: { label: "Incentive", color: "green" },
  REFERRAL: { label: "Referral", color: "cyan" },
  ADJUSTMENT: { label: "Adjustment", color: "geekblue" },
  PENALTY: { label: "Penalty", color: "red" },
};

/** Every credit and penalty in the chosen dates, with the reason and the booking behind it. */
function MoneyLedgerCard({ record }: { record: HeroPerformanceRecord }) {
  const heroId = record.hero.id;
  const { fromDate, toDate } = record.range;
  const { data, isLoading } = useQuery({
    queryKey: ["hero-money-ledger", heroId, fromDate, toDate],
    queryFn: () => getHeroMoneyLedger(heroId, fromDate, toDate),
  });

  return (
    <Card size="small" title="Earnings and penalties — with reasons">
      {isLoading ? (
        <Spin />
      ) : !data || data.entries.length === 0 ? (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Nothing credited or deducted in this period" />
      ) : (
        <>
          <Space size={[6, 6]} wrap style={{ marginBottom: 10 }}>
            {data.totals.commission > 0 && <Tag color="blue">Commission ₹{formatMoney(data.totals.commission)}</Tag>}
            <Tag color="green">Incentives ₹{formatMoney(data.totals.incentives)}</Tag>
            <Tag color="red">Penalties −₹{formatMoney(data.totals.penalties)}</Tag>
            <Tag color={data.totals.net >= 0 ? "success" : "error"}>Net ₹{formatMoney(data.totals.net)}</Tag>
          </Space>
          <Table<HeroMoneyEntry>
            rowKey="id"
            size="small"
            dataSource={data.entries}
            pagination={{ pageSize: 10, hideOnSinglePage: true, showSizeChanger: false }}
            columns={[
              { title: "When", dataIndex: "createdAt", width: 108, render: (v: string) => dayjs(v).format("DD MMM, hh:mm A") },
              {
                title: "Why",
                render: (_, e) => (
                  <div>
                    <Tag color={LEDGER_TAG[e.kind].color} style={{ marginRight: 6 }}>{LEDGER_TAG[e.kind].label}</Tag>
                    <Text>{e.reason}</Text>
                    {e.bookingNo && <div><Text type="secondary" style={{ fontSize: 12 }}>Booking {e.bookingNo}</Text></div>}
                  </div>
                ),
              },
              {
                title: "Amount",
                dataIndex: "signedAmount",
                align: "right",
                width: 90,
                render: (v: number) => (
                  <Text strong style={{ color: v < 0 ? "var(--jf-danger)" : "var(--jf-success)" }}>
                    {v < 0 ? "−" : "+"}₹{formatMoney(Math.abs(v))}
                  </Text>
                ),
              },
            ]}
          />
        </>
      )}
    </Card>
  );
}

function PerformanceDrawer({ record, onClose }: { record: HeroPerformanceRecord | null; onClose: () => void }) {
  return (
    <Drawer
      title={record ? `${record.hero.name ?? `Hero #${record.hero.id}`} Performance` : "Performance"}
      open={!!record}
      onClose={onClose}
      width={720}
    >
      {!record ? null : (
        <Space direction="vertical" size={16} style={{ width: "100%" }}>
          <Card size="small">
            <Row gutter={12} align="middle">
              <Col>
                <Progress
                  type="circle"
                  percent={record.overallScore}
                  size={86}
                  strokeColor={scoreColor(record.overallScore)}
                />
              </Col>
              <Col flex={1}>
                <Title level={4} style={{ margin: 0 }}>{record.grade}</Title>
                <Text type="secondary">
                  {dayjs(record.range.fromDate).format("DD MMM")} - {dayjs(record.range.toDate).format("DD MMM YYYY")}
                </Text>
                <div style={{ marginTop: 8 }}>
                  <Tag color="green">+₹{formatMoney(record.money.incentivesTotal)} incentives</Tag>
                  <Tag color="red">-₹{formatMoney(record.money.penaltiesTotal)} penalties</Tag>
                </div>
              </Col>
            </Row>
          </Card>

          <MoneyLedgerCard record={record} />

          {record.categories.map((c) => (
            <Card key={c.key} size="small">
              <Row gutter={12} align="middle">
                <Col flex={1}>
                  <Text strong>{c.label}</Text>
                  <div><Text type="secondary" style={{ fontSize: 12 }}>{c.description}</Text></div>
                  <div style={{ marginTop: 6 }}>
                    <Tag color="green">Good {c.good}</Tag>
                    <Tag color={c.bad ? "red" : "default"}>Issues {c.bad}</Tag>
                  </div>
                </Col>
                <Col style={{ width: 130 }}>
                  <Progress percent={c.score} size="small" strokeColor={scoreColor(c.score)} />
                  <Text type="secondary" style={{ fontSize: 12 }}>{c.valueText}</Text>
                </Col>
              </Row>
            </Card>
          ))}

          <Card size="small" title="Recent Issues">
            {record.recentIssues.length === 0 ? (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No issues in this period" />
            ) : (
              <Space direction="vertical" size={8} style={{ width: "100%" }}>
                {record.recentIssues.map((issue, idx) => (
                  <IssueRow key={`${issue.type}-${issue.bookingId ?? idx}-${issue.occurredAt}`} issue={issue} />
                ))}
              </Space>
            )}
          </Card>
        </Space>
      )}
    </Drawer>
  );
}

function IssueRow({ issue }: { issue: HeroPerformanceIssue }) {
  return (
    <div style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
      <Tag color={ISSUE_COLOR[issue.type] ?? "default"} style={{ marginTop: 2 }}>{issue.label}</Tag>
      <div style={{ flex: 1 }}>
        <Text>{issue.description}</Text>
        <div>
          <Text type="secondary" style={{ fontSize: 12 }}>
            {issue.bookingNo ?? (issue.bookingId ? `Booking #${issue.bookingId}` : "Wallet entry")} · {dayjs(issue.occurredAt).format("DD MMM, hh:mm A")}
          </Text>
        </div>
      </div>
      {issue.amount != null && <Text strong style={{ color: "var(--jf-danger)" }}>₹{formatMoney(issue.amount)}</Text>}
    </div>
  );
}

function scoreColor(score: number) {
  if (score >= 80) return "#16a34a";
  if (score >= 60) return "#f59e0b";
  return "#dc2626";
}

function tagColor(score: number) {
  if (score >= 80) return "green";
  if (score >= 60) return "gold";
  return "red";
}

function formatDays(value: number) {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function formatMoney(value: number) {
  return Math.round(value).toLocaleString("en-IN");
}
