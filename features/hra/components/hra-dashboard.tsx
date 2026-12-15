"use client";

import { useMemo, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Alert, App, Button, Card, Col, DatePicker, Empty, Row, Segmented, Select, Skeleton, Space, Table, Tag, Tooltip, Typography, theme,
} from "antd";
import { FileExcelOutlined, InfoCircleOutlined } from "@ant-design/icons";
import {
  Bar, BarChart, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer,
  Tooltip as ChartTooltip, XAxis, YAxis,
} from "recharts";
import dayjs, { type Dayjs } from "dayjs";
import { chartChrome, palette } from "@/constants/brand";
import { useThemeStore } from "@/stores/theme-store";
import { KpiTiles, formatCount, type Kpi } from "@/features/reports/components/report-kpis";
import { listActiveCities, listActiveHubs, listActiveStates } from "@/features/master/services/master-service";
import {
  downloadHrReport, getHrAnalytics, type HrAnalytics, type HrAnalyticsParams, type HrHeroPerson, type HrStaffPerson,
} from "../services/hra-service";

const { RangePicker } = DatePicker;
const { Title, Text } = Typography;

/** The server counts at most this many days at once. */
const MAX_RANGE_DAYS = 92;

type Range = [Dayjs, Dayjs];

const rate = (value: number | null) => (value === null ? "—" : `${value}%`);
const shortDate = (key: string) => dayjs(key).format("D MMM");

function regionLabel(region: HrAnalytics["region"]) {
  return [region.hub, region.city, region.state].filter(Boolean).join(", ") || "All regions you can see";
}

function Section({ title, extra, children }: { title: ReactNode; extra?: ReactNode; children: ReactNode }) {
  return (
    <Card title={title} extra={extra} style={{ marginBottom: 16 }} styles={{ body: { paddingTop: 12 } }}>
      {children}
    </Card>
  );
}

/** A count waiting on HR; highlighted while it is not zero. */
function WaitingTile({ label, value, hint }: { label: string; value: number; hint: string }) {
  const { token } = theme.useToken();
  const mode = useThemeStore((s) => s.mode);
  const p = palette(mode);
  return (
    <Tooltip title={hint}>
      <div
        style={{
          border: `1px solid ${value > 0 ? p.warning : token.colorBorderSecondary}`,
          borderRadius: token.borderRadiusLG,
          padding: "10px 14px",
          background: token.colorBgContainer,
          height: "100%",
        }}
      >
        <div style={{ fontSize: 24, fontWeight: 700, color: value > 0 ? p.warning : token.colorTextSecondary, fontVariantNumeric: "tabular-nums" }}>
          {formatCount(value)}
        </div>
        <Text type="secondary" style={{ fontSize: 12 }}>{label}</Text>
      </div>
    </Tooltip>
  );
}

function useChartStyle() {
  const { token } = theme.useToken();
  const mode = useThemeStore((s) => s.mode);
  const chrome = chartChrome(mode);
  return {
    p: palette(mode),
    chrome,
    tooltip: {
      contentStyle: { background: token.colorBgElevated, border: `1px solid ${token.colorBorder}`, borderRadius: token.borderRadius },
      labelStyle: { color: token.colorText, fontWeight: 600 },
    },
    legend: { color: token.colorTextSecondary, fontSize: 12.5 },
  };
}

function StaffDayChart({ daily }: { daily: HrAnalytics["staff"]["daily"] }) {
  const { p, chrome, tooltip, legend } = useChartStyle();
  if (daily.length === 0) return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No days to show yet" />;
  const data = daily.map((day) => ({ ...day, label: shortDate(day.date) }));
  const holidayOf = new Map(data.map((day) => [day.label, day.holidays]));
  return (
    <ResponsiveContainer width="100%" height={280}>
      <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
        <CartesianGrid vertical={false} stroke={chrome.grid} />
        <XAxis dataKey="label" tick={{ fill: chrome.axis, fontSize: 12 }} tickLine={false} minTickGap={12} />
        <YAxis allowDecimals={false} tick={{ fill: chrome.axis, fontSize: 12 }} axisLine={false} tickLine={false} width={36} />
        <ChartTooltip
          {...tooltip}
          labelFormatter={(label) => {
            const holidays = holidayOf.get(String(label)) ?? [];
            return holidays.length ? `${label} · ${holidays.join(", ")}` : String(label);
          }}
        />
        <Legend wrapperStyle={legend} />
        <Bar dataKey="present" name="Present" stackId="day" fill={p.success} />
        <Bar dataKey="late" name="Late" stackId="day" fill={p.warning} />
        <Bar dataKey="halfDay" name="Half day" stackId="day" fill={p.primaryText} />
        <Bar dataKey="onLeave" name="On leave" stackId="day" fill={p.info} />
        <Bar dataKey="absent" name="Not checked in" stackId="day" fill={p.danger} />
        <Bar dataKey="off" name="Holiday" stackId="day" fill={chrome.grid} />
      </BarChart>
    </ResponsiveContainer>
  );
}

function HeroDayChart({ daily }: { daily: HrAnalytics["heroes"]["daily"] }) {
  const { p, chrome, tooltip, legend } = useChartStyle();
  if (daily.length === 0) return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No days to show yet" />;
  const data = daily.map((day) => ({ ...day, label: shortDate(day.date) }));
  return (
    <ResponsiveContainer width="100%" height={280}>
      <ComposedChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
        <CartesianGrid vertical={false} stroke={chrome.grid} />
        <XAxis dataKey="label" tick={{ fill: chrome.axis, fontSize: 12 }} tickLine={false} minTickGap={12} />
        <YAxis allowDecimals={false} tick={{ fill: chrome.axis, fontSize: 12 }} axisLine={false} tickLine={false} width={36} />
        <ChartTooltip {...tooltip} />
        <Legend wrapperStyle={legend} />
        <Bar dataKey="full" name="Full day" stackId="day" fill={p.success} />
        <Bar dataKey="half" name="Half day" stackId="day" fill={p.warning} />
        <Bar dataKey="short" name="Under half" stackId="day" fill={p.textMuted} />
        <Line dataKey="missed" name="Missed punch-out" type="monotone" stroke={p.danger} strokeWidth={2} dot={{ r: 2 }} />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

/** Counts by a key, as tags; the keys arrive in the server's words (CASUAL, APPROVED…). */
function Breakdown({ counts, empty }: { counts: Record<string, number>; empty: string }) {
  const entries = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  if (entries.length === 0) return <Text type="secondary">{empty}</Text>;
  return (
    <Space size={[6, 6]} wrap>
      {entries.map(([key, count]) => (
        <Tag key={key}>
          {key.replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase())}: <b>{count}</b>
        </Tag>
      ))}
    </Space>
  );
}

export function HraDashboardView({ hideHeader = false }: { hideHeader?: boolean } = {}) {
  const { message } = App.useApp();
  const [range, setRange] = useState<Range>(() => [dayjs().startOf("month"), dayjs()]);
  const [stateId, setStateId] = useState<number>();
  const [cityId, setCityId] = useState<number>();
  const [hubId, setHubId] = useState<number>();
  const [downloading, setDownloading] = useState(false);
  const [attendanceView, setAttendanceView] = useState<"ALL" | "STAFF" | "HEROES">("ALL");

  const params: HrAnalyticsParams = {
    from: range[0].format("YYYY-MM-DD"),
    to: range[1].format("YYYY-MM-DD"),
    stateId,
    cityId,
    hubId,
  };

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["hra-analytics", params.from, params.to, stateId, cityId, hubId],
    queryFn: () => getHrAnalytics(params),
  });

  // Pickers list only the person's own regions (the server filters them).
  const { data: states = [] } = useQuery({ queryKey: ["hra-analytics-states"], queryFn: listActiveStates });
  const { data: cities = [] } = useQuery({
    queryKey: ["hra-analytics-cities", stateId],
    queryFn: () => listActiveCities(stateId),
  });
  const { data: hubs = [] } = useQuery({
    queryKey: ["hra-analytics-hubs", cityId],
    queryFn: () => listActiveHubs(cityId),
    enabled: cityId !== undefined,
  });

  const presets = useMemo(() => {
    const today = dayjs();
    return [
      { label: "Today", value: [today, today] as Range },
      { label: "This week", value: [today.startOf("week"), today] as Range },
      { label: "This month", value: [today.startOf("month"), today] as Range },
      { label: "Last month", value: [today.subtract(1, "month").startOf("month"), today.subtract(1, "month").endOf("month")] as Range },
      { label: "Last 30 days", value: [today.subtract(29, "day"), today] as Range },
    ];
  }, []);

  const handleDownload = async () => {
    setDownloading(true);
    try {
      await downloadHrReport(params);
    } catch {
      void message.error("The report could not be made. Try again.");
    } finally {
      setDownloading(false);
    }
  };

  const staffKpis: Kpi[] = data
    ? [
        { label: "Staff", value: formatCount(data.staff.headcount), color: "navy" },
        { label: "Attendance", value: rate(data.staff.attendance.rate), color: "purple" },
        { label: "Present", value: formatCount(data.staff.attendance.present), color: "green" },
        { label: "Late", value: formatCount(data.staff.attendance.late), color: "orange" },
        { label: "Half days", value: formatCount(data.staff.attendance.halfDay), color: "info" },
        { label: "On leave", value: formatCount(data.staff.attendance.onLeave), color: "info" },
        { label: "Not checked in", value: formatCount(data.staff.attendance.absent), color: "red" },
      ]
    : [];

  const heroKpis: Kpi[] = data
    ? [
        { label: "Active heroes", value: formatCount(data.heroes.roster.active), color: "navy" },
        { label: "On duty now", value: formatCount(data.heroes.onDutyNow), color: "green" },
        { label: "New applications", value: formatCount(data.heroes.newApplications), color: "purple" },
        { label: "Punch-ins", value: formatCount(data.heroes.attendance.punchIns), color: "info" },
        { label: "Full days", value: formatCount(data.heroes.attendance.fullDays), color: "green" },
        { label: "Half days", value: formatCount(data.heroes.attendance.halfDays), color: "orange" },
        { label: "Missed punch-outs", value: formatCount(data.heroes.attendance.missedPunchOuts), color: "red" },
      ]
    : [];

  const staffToWatch = useMemo(
    () => (data?.staff.people ?? []).filter((person) => person.absent > 0).sort((a, b) => b.absent - a.absent).slice(0, 5),
    [data],
  );
  const heroesToWatch = useMemo(
    () =>
      (data?.heroes.people ?? [])
        .filter((hero) => hero.missedPunchOuts + hero.shortDays > 0)
        .sort((a, b) => b.missedPunchOuts - a.missedPunchOuts || b.shortDays - a.shortDays)
        .slice(0, 5),
    [data],
  );

  return (
    <div>
      <Row align="middle" justify="space-between" gutter={[12, 12]} style={{ marginBottom: 16 }}>
        <Col>
          {!hideHeader && <Title level={3} style={{ margin: 0 }}>HR Dashboard</Title>}
          <Text type="secondary">
            {data ? `${regionLabel(data.region)} · ${data.range.days} day${data.range.days === 1 ? "" : "s"} counted` : "Staff and heroes in your regions"}
          </Text>
        </Col>
        <Col>
          <Space wrap>
            <RangePicker
              value={range}
              presets={presets}
              format="DD MMM YYYY"
              allowClear={false}
              disabledDate={(day) => day.isAfter(dayjs(), "day")}
              onChange={(dates) => {
                if (!dates?.[0] || !dates[1]) return;
                if (dates[1].diff(dates[0], "day") + 1 > MAX_RANGE_DAYS) {
                  void message.warning(`Pick at most ${MAX_RANGE_DAYS} days`);
                  return;
                }
                setRange([dates[0], dates[1]]);
              }}
            />
            <Select
              allowClear
              placeholder="All states"
              style={{ minWidth: 140 }}
              value={stateId}
              options={states.map((state) => ({ value: state.id, label: state.name }))}
              onChange={(value?: number) => {
                setStateId(value);
                setCityId(undefined);
                setHubId(undefined);
              }}
            />
            <Select
              allowClear
              placeholder="All cities"
              style={{ minWidth: 140 }}
              value={cityId}
              options={cities.map((city) => ({ value: city.id, label: city.name }))}
              onChange={(value?: number) => {
                setCityId(value);
                setHubId(undefined);
              }}
            />
            <Select
              allowClear
              placeholder="All hubs"
              style={{ minWidth: 160 }}
              value={hubId}
              disabled={cityId === undefined}
              options={hubs.map((hub) => ({ value: hub.id, label: hub.name }))}
              onChange={(value?: number) => setHubId(value)}
            />
            <Button type="primary" icon={<FileExcelOutlined />} loading={downloading} onClick={() => void handleDownload()}>
              Download report
            </Button>
          </Space>
        </Col>
      </Row>

      {isLoading ? (
        <Skeleton active paragraph={{ rows: 12 }} />
      ) : isError || !data ? (
        <Alert
          type="error"
          showIcon
          message="The HR Dashboard could not be loaded."
          description={(error as { response?: { data?: { message?: string } } } | null)?.response?.data?.message}
          action={<Button size="small" onClick={() => void refetch()}>Try again</Button>}
        />
      ) : (
        <>
          <Row gutter={[12, 12]} style={{ marginBottom: 16 }}>
            <Col xs={24} sm={12} md={8} xl={6}>
              <WaitingTile label="Heroes awaiting verification" value={data.needsAction.heroApplications} hint="Heroes → Verification" />
            </Col>
          </Row>

          <Segmented
            value={attendanceView}
            onChange={(value) => setAttendanceView(value as typeof attendanceView)}
            options={[
              { label: "All Attendance", value: "ALL" },
              { label: "Staff Attendance", value: "STAFF" },
              { label: "Heroes Attendance", value: "HEROES" },
            ]}
            style={{ marginBottom: 16 }}
          />

          <Row gutter={[16, 16]}>
            {attendanceView !== "HEROES" && (
              <Col xs={24} xl={attendanceView === "ALL" ? 12 : 24}>
                <Section
                  title="Staff attendance"
                  extra={
                    <Tooltip title="Attendance = days attended ÷ days expected at work. A day on approved leave or a holiday from HR Admin → Holidays is not expected; a half day counts as half.">
                      <InfoCircleOutlined />
                    </Tooltip>
                  }
                >
                  <KpiTiles items={staffKpis} />
                  <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
                    <Col xs={24} xl={attendanceView === "ALL" ? 24 : 16}>
                      <StaffDayChart daily={data.staff.daily} />
                    </Col>
                    <Col xs={24} xl={attendanceView === "ALL" ? 24 : 8}>
                      <Space direction="vertical" size={14} style={{ width: "100%" }}>
                        <div>
                          <Text strong>Leave requests made</Text>
                          <div style={{ marginTop: 6 }}>
                            <Breakdown counts={data.staff.leaveRequests.byType} empty="None in this range" />
                          </div>
                          <div style={{ marginTop: 6 }}>
                            <Breakdown counts={data.staff.leaveRequests.byStatus} empty="" />
                          </div>
                        </div>
                        <div>
                          <Text strong>Dashboard logins</Text>
                          <div>
                            <Text>{formatCount(data.staff.logins.total)}</Text>
                            {data.staff.logins.blocked ? <Text type="danger"> · {formatCount(data.staff.logins.blocked)} blocked</Text> : null}
                          </div>
                        </div>
                        <div>
                          <Text strong>Most days not checked in</Text>
                          <Table<HrStaffPerson>
                            size="small"
                            rowKey="id"
                            pagination={false}
                            dataSource={staffToWatch}
                            locale={{ emptyText: "Everyone checked in on every working day" }}
                            columns={[
                              { title: "Name", dataIndex: "name", ellipsis: true },
                              { title: "Days", dataIndex: "absent", width: 60, align: "right" },
                              { title: "Attendance", dataIndex: "rate", width: 96, align: "right", render: (value: number | null) => rate(value) },
                            ]}
                          />
                        </div>
                      </Space>
                    </Col>
                  </Row>
                </Section>
              </Col>
            )}

            {attendanceView !== "STAFF" && (
              <Col xs={24} xl={attendanceView === "ALL" ? 12 : 24}>
                <Section
                  title="Hero attendance"
                  extra={
                    <Tooltip title="A hero day is read as payroll reads it: full and half days by the Day rules of the hero's shift (Work schedules), and a day without a punch-out is a half day at most.">
                      <InfoCircleOutlined />
                    </Tooltip>
                  }
                >
                  <KpiTiles items={heroKpis} />
                  <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
                    <Col xs={24} xl={attendanceView === "ALL" ? 24 : 16}>
                      <HeroDayChart daily={data.heroes.daily} />
                    </Col>
                    <Col xs={24} xl={attendanceView === "ALL" ? 24 : 8}>
                      <Space direction="vertical" size={14} style={{ width: "100%" }}>
                        <div>
                          <Text strong>Roster</Text>
                          <div style={{ marginTop: 6 }}>
                            <Space size={[6, 6]} wrap>
                              <Tag color="green">Active: <b>{data.heroes.roster.active}</b></Tag>
                              <Tag color="gold">Awaiting verification: <b>{data.heroes.roster.pending}</b></Tag>
                              <Tag>Inactive: <b>{data.heroes.roster.inactive}</b></Tag>
                              <Tag color="red">Suspended: <b>{data.heroes.roster.suspended}</b></Tag>
                              <Tag>Rejected: <b>{data.heroes.roster.rejected}</b></Tag>
                              <Tag color="purple">Verified in range: <b>{data.heroes.verifiedInRange}</b></Tag>
                            </Space>
                          </div>
                        </div>
                        <div>
                          <Text strong>Leave</Text>
                          <div style={{ marginTop: 6 }}>
                            <Breakdown counts={data.heroes.leaves.byStatus} empty="No leave in this range" />
                          </div>
                          <Text type="secondary" style={{ fontSize: 12 }}>
                            {formatCount(data.heroes.leaves.approvedDays)} approved leave days · {formatCount(data.heroes.leaves.weekendRequests)} weekend requests
                          </Text>
                        </div>
                        <div>
                          <Text strong>Requests</Text>
                          <div style={{ marginTop: 6 }}>
                            <Breakdown counts={data.heroes.attendanceRequests.byKind} empty="No leave-early or punch-in-again requests" />
                          </div>
                          <div style={{ marginTop: 6 }}>
                            <Text type="secondary" style={{ fontSize: 12 }}>Off-day work: </Text>
                            <Breakdown counts={data.heroes.offDayRequests.byStatus} empty="none" />
                          </div>
                        </div>
                        <div>
                          <Text strong>Most missed punch-outs</Text>
                          <Table<HrHeroPerson>
                            size="small"
                            rowKey="id"
                            pagination={false}
                            dataSource={heroesToWatch}
                            locale={{ emptyText: "Every hero punched out properly" }}
                            columns={[
                              { title: "Hero", dataIndex: "name", ellipsis: true, render: (name: string | null, hero) => name ?? `Hero #${hero.id}` },
                              { title: "Missed", dataIndex: "missedPunchOuts", width: 70, align: "right" },
                              { title: "Under half", dataIndex: "shortDays", width: 86, align: "right" },
                            ]}
                          />
                        </div>
                      </Space>
                    </Col>
                  </Row>
                </Section>
              </Col>
            )}
          </Row>

          <Section title="By city">
            <Table
              size="small"
              rowKey={(row) => row.cityId ?? 0}
              pagination={false}
              dataSource={data.cities}
              scroll={{ x: 640 }}
              locale={{ emptyText: "No staff or heroes in these regions" }}
              columns={[
                { title: "City", dataIndex: "city" },
                { title: "Staff", dataIndex: "staff", align: "right" },
                { title: "Staff attendance", dataIndex: "staffRate", align: "right", render: (value: number | null) => rate(value) },
                { title: "Active heroes", dataIndex: "heroesActive", align: "right" },
                { title: "Awaiting verification", dataIndex: "heroesPending", align: "right" },
                { title: "Hero punch-ins", dataIndex: "heroPunchIns", align: "right" },
              ]}
            />
          </Section>
        </>
      )}
    </div>
  );
}
