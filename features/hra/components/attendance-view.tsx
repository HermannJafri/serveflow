"use client";

import { useMemo, useState } from "react";
import { DataTable } from "@/components/shared/data-table";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, App, Avatar, Button, Card, Col, DatePicker, Dropdown, Empty, Image, Input, Popconfirm, Row, Segmented, Select, Skeleton, Space, Tag, Tooltip, Typography, type TableProps } from "antd";
import {
  CalendarOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  CloseCircleOutlined,
  DownOutlined,
  EnvironmentOutlined,
  FieldTimeOutlined,
  LoginOutlined,
  SearchOutlined,
  TableOutlined,
  TeamOutlined,
  WarningOutlined,
} from "@ant-design/icons";
import dayjs, { type Dayjs } from "dayjs";
import {
  getStaffAttendanceMonth,
  listAttendance,
  listLateInforms,
  reviewLateInform,
  setStaffDayOverride,
  type AttendanceRecord,
} from "../services/hra-service";
import { useAuthStore } from "@/stores/auth-store";
import { getApiErrorMessage } from "@/lib/utils/errors";
import { listPayrollEmployees } from "@/features/payroll/services/payroll-service";
import { EmployeeHeader, MonthCalendar, MonthKpis, MonthSwitcher } from "./attendance-month";

const { Title, Text } = Typography;
const { RangePicker } = DatePicker;

const STATUS_META: Record<AttendanceRecord["status"], { color: string; label: string }> = {
  PRESENT:  { color: "green",  label: "Present" },
  LATE:     { color: "orange", label: "Late" },
  HALF_DAY: { color: "gold",   label: "Half day" },
  ABSENT:   { color: "red",    label: "Absent" },
};

/** A day the sweep closed is not a punch-out; one with no check-out yet is still open. */
const neverPunchedOut = (r: AttendanceRecord) => r.checkoutReason === "PUNCH_OUT_MISSED";
const stillIn = (r: AttendanceRecord) => !r.checkOutAt && !neverPunchedOut(r);

const RANGE_PRESETS: { label: string; value: [Dayjs, Dayjs] }[] = [
  { label: "Today", value: [dayjs().startOf("day"), dayjs()] },
  { label: "Yesterday", value: [dayjs().subtract(1, "day").startOf("day"), dayjs().subtract(1, "day")] },
  { label: "Last 7 days", value: [dayjs().subtract(6, "day").startOf("day"), dayjs()] },
  { label: "This month", value: [dayjs().startOf("month"), dayjs()] },
  { label: "Last month", value: [dayjs().subtract(1, "month").startOf("month"), dayjs().subtract(1, "month").endOf("month")] },
];

function Kpi({ icon, label, value, color, active, onClick }: {
  icon: React.ReactNode; label: string; value: number; color: string; active?: boolean; onClick?: () => void;
}) {
  return (
    <Card
      size="small"
      hoverable={Boolean(onClick)}
      onClick={onClick}
      styles={{ body: { padding: 12 } }}
      style={{ borderColor: active ? color : undefined, boxShadow: active ? `0 0 0 1px ${color}` : undefined }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <div style={{ width: 34, height: 34, borderRadius: 9, display: "grid", placeItems: "center", background: `${color}1f`, color, fontSize: 16, flexShrink: 0 }}>
          {icon}
        </div>
        <div>
          <Text type="secondary" style={{ fontSize: 12 }}>{label}</Text>
          <div style={{ fontSize: 19, fontWeight: 650, lineHeight: 1.2 }}>{value}</div>
        </div>
      </div>
    </Card>
  );
}

type StatusFilter = AttendanceRecord["status"] | "STILL_IN" | "MISSED_OUT" | "ALL";

export function HraAttendanceView({ hideHeader = false }: { hideHeader?: boolean } = {}) {
  const isSuperAdmin = useAuthStore((state) => state.user?.role === "SUPER_ADMIN");
  const [viewMode, setViewMode] = useState<"table" | "calendar">("table");
  const [range, setRange] = useState<[Dayjs, Dayjs]>(() => [dayjs().startOf("month"), dayjs()]);
  const [fromDate, toDate] = range;
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [hubFilter, setHubFilter] = useState<number | undefined>();

  const { data, isLoading, isError } = useQuery({
    queryKey: ["hra-attendance", fromDate.format("YYYY-MM-DD"), toDate.format("YYYY-MM-DD")],
    queryFn: () => listAttendance({ fromDate: fromDate.format("YYYY-MM-DD"), toDate: toDate.format("YYYY-MM-DD"), limit: 200 }),
    enabled: viewMode === "table",
  });

  const records = useMemo(() => data?.records ?? [], [data]);

  const hubs = useMemo(() => {
    const map = new Map<number, string>();
    for (const r of records) if (r.user?.hub) map.set(r.user.hub.id, r.user.hub.name);
    return [...map].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label));
  }, [records]);

  // Search and hub narrow the counts too; the status filter then picks within them.
  const scoped = useMemo(() => {
    const q = search.trim().toLowerCase();
    return records.filter((r) => {
      if (hubFilter && r.user?.hub?.id !== hubFilter) return false;
      if (!q) return true;
      return [r.user?.name, r.user?.employeeCode, r.user?.username].some((v) => v?.toLowerCase().includes(q));
    });
  }, [records, search, hubFilter]);

  const counts = useMemo(() => ({
    people: new Set(scoped.map((r) => r.userId)).size,
    PRESENT: scoped.filter((r) => r.status === "PRESENT").length,
    LATE: scoped.filter((r) => r.status === "LATE").length,
    HALF_DAY: scoped.filter((r) => r.status === "HALF_DAY").length,
    ABSENT: scoped.filter((r) => r.status === "ABSENT").length,
    STILL_IN: scoped.filter(stillIn).length,
    MISSED_OUT: scoped.filter(neverPunchedOut).length,
  }), [scoped]);

  const visible = useMemo(() => scoped.filter((r) => {
    if (statusFilter === "ALL") return true;
    if (statusFilter === "STILL_IN") return stillIn(r);
    if (statusFilter === "MISSED_OUT") return neverPunchedOut(r);
    return r.status === statusFilter;
  }), [scoped, statusFilter]);

  const toggle = (value: StatusFilter) => setStatusFilter((current) => (current === value ? "ALL" : value));

  const columns: TableProps<AttendanceRecord>["columns"] = [
    {
      title: "Employee",
      fixed: "left",
      render: (_, r) => (
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <Avatar src={r.user?.profilePhotoUrl ?? undefined} size={34} style={{ background: "var(--jf-primary)" }}>{r.user?.name?.[0]}</Avatar>
          <div>
            <Text strong style={{ fontSize: 13 }}>{r.user?.name ?? `#${r.userId}`}</Text>
            <div><Text type="secondary" style={{ fontSize: 11 }}>{r.user?.employeeCode ?? r.user?.username ?? "—"}</Text></div>
          </div>
        </div>
      ),
    },
    {
      title: "Date",
      responsive: ["sm" as const],
      dataIndex: "attendanceDate",
      sorter: (a, b) => dayjs(a.attendanceDate).valueOf() - dayjs(b.attendanceDate).valueOf(),
      render: (d: string) => (
        <div>
          <Text>{dayjs(d).format("DD MMM YYYY")}</Text>
          <div><Text type="secondary" style={{ fontSize: 11 }}>{dayjs(d).format("dddd")}</Text></div>
        </div>
      ),
      width: 130,
    },
    {
      title: "Hub",
      responsive: ["lg" as const],
      render: (_, r) => r.user?.hub?.name ?? "—",
      width: 120,
    },
    {
      title: "Check-In",
      dataIndex: "checkInAt",
      sorter: (a, b) => dayjs(a.checkInAt).valueOf() - dayjs(b.checkInAt).valueOf(),
      render: (t: string) => <span><ClockCircleOutlined style={{ color: "var(--jf-success)" }} /> {dayjs(t).format("HH:mm")}</span>,
      width: 100,
    },
    {
      title: "Check-Out",
      dataIndex: "checkOutAt",
      // A day the sweep closed is not a punch-out. Showing its time as one
      // would read as somebody having punched out when nobody did.
      render: (time: string | null, r) =>
        neverPunchedOut(r) ? (
          <Tag color="orange" icon={<WarningOutlined />}>Never punched out</Tag>
        ) : time ? (
          <span><CheckCircleOutlined style={{ color: "var(--jf-primary)" }} /> {dayjs(time).format("HH:mm")}</span>
        ) : (
          <Tag color="processing">Still in</Tag>
        ),
      width: 150,
    },
    {
      title: "Duration",
      // Blank while the day is still open rather than a number that grows as
      // you watch it — that is not how long they worked, it is what time it is.
      render: (_, r) => {
        if (!r.checkOutAt) return <Text type="secondary">—</Text>;
        const minutes = Math.max(0, dayjs(r.checkOutAt).diff(dayjs(r.checkInAt), "minute"));
        const label = `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m`;
        return neverPunchedOut(r)
          ? <Text type="secondary">{label} <Text type="secondary" style={{ fontSize: 11 }}>(to shift end)</Text></Text>
          : <Text strong>{label}</Text>;
      },
      width: 130,
    },
    {
      title: "Distance",
      responsive: ["lg" as const],
      dataIndex: "hubDistanceMeters",
      render: (m: number | null, r) => (
        <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          {m != null ? <Tag icon={<EnvironmentOutlined />} color={m <= 500 ? "green" : "red"}>in {m}m</Tag> : <Text type="secondary">—</Text>}
          {r.checkOutDistanceMeters != null ? (
            <Tag icon={<EnvironmentOutlined />} color={r.checkOutDistanceMeters <= 500 ? "green" : "red"}>out {r.checkOutDistanceMeters}m</Tag>
          ) : null}
        </div>
      ),
      width: 110,
    },
    {
      // The same pair Hero Attendance shows. A punch is a selfie plus a
      // location; the location was on screen and the selfie was not, so a
      // half day could not be questioned without opening the record.
      title: "Photos",
      responsive: ["md" as const],
      width: 120,
      render: (_, r) =>
        r.checkInSelfieUrl || r.checkOutSelfieUrl ? (
          <Space size={6}>
            {r.checkInSelfieUrl ? (
              <div>
                <Image src={r.checkInSelfieUrl} width={44} height={44} style={{ objectFit: "cover", borderRadius: 6 }} alt="Punch-in selfie" />
                <div style={{ fontSize: 10, color: "var(--jf-text-secondary)" }}>In</div>
              </div>
            ) : null}
            {r.checkOutSelfieUrl ? (
              <div>
                <Image src={r.checkOutSelfieUrl} width={44} height={44} style={{ objectFit: "cover", borderRadius: 6 }} alt="Punch-out selfie" />
                <div style={{ fontSize: 10, color: "var(--jf-text-secondary)" }}>Out</div>
              </div>
            ) : null}
          </Space>
        ) : (
          <Text type="secondary">—</Text>
        ),
    },
    {
      title: "Status",
      dataIndex: "status",
      render: (s: AttendanceRecord["status"], r) => (
        <Space orientation="vertical" size={2}>
          <Tag color={STATUS_META[s]?.color}>{STATUS_META[s]?.label ?? s}</Tag>
          {r.lateLop ? (
            <Tooltip title="A late day past this month's free ones: a whole day of loss of pay">
              <Tag color="red" style={{ fontSize: 11 }}>LOP</Tag>
            </Tooltip>
          ) : null}
          {r.lateInformed ? (
            <Tooltip title="Told the office in advance, and approved: not counted as late">
              <Tag color="blue" style={{ fontSize: 11 }}>Informed</Tag>
            </Tooltip>
          ) : null}
          {r.dayOverride && MARK_META[r.dayOverride as StaffMark] ? (
            <Tooltip title={markedTitle(r)}>
              <Tag color="purple" style={{ fontSize: 11 }}>{MARK_META[r.dayOverride as StaffMark].tag}</Tag>
            </Tooltip>
          ) : null}
        </Space>
      ),
      width: 120,
    },
    // Only a super admin may mark a staff day full; the server refuses anyone else.
    ...(isSuperAdmin
      ? [
          {
            title: "",
            key: "mark",
            width: 130,
            render: (_: unknown, r: AttendanceRecord) => <StaffDayMarkAction record={r} />,
          },
        ]
      : []),
  ];

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 16 }}>
        {!hideHeader ? (
          <div>
            <Title level={3} style={{ margin: 0 }}>Attendance Records</Title>
            <Text type="secondary">Dashboard staff check-ins and timing</Text>
          </div>
        ) : (
          <div>
            <Text strong style={{ fontSize: 16 }}>Staff Attendance</Text>
            <div><Text type="secondary">Every employee&apos;s check-ins, with a month view per person</Text></div>
          </div>
        )}
        <Segmented
          value={viewMode}
          onChange={(v) => setViewMode(v as "table" | "calendar")}
          options={[
            { label: "Records", value: "table", icon: <TableOutlined /> },
            { label: "Employee calendar", value: "calendar", icon: <CalendarOutlined /> },
          ]}
        />
      </div>

      {viewMode === "calendar" ? (
        <StaffAttendanceCalendarPanel />
      ) : (
        <>
          <LateInformsCard />
          <Text type="secondary" style={{ display: "block", fontSize: 12, marginBottom: 12 }}>
            Full and half day hours, the punch-out window and late arrivals are set on each staff shift: HR Admin → Payroll &amp; Policies → Work schedules.
          </Text>
          <Card size="small" style={{ marginBottom: 12 }} styles={{ body: { padding: 12 } }}>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              <RangePicker
                value={range}
                onChange={(v) => v && v[0] && v[1] && setRange([v[0], v[1]])}
                format="DD MMM YYYY"
                allowClear={false}
                presets={RANGE_PRESETS}
                disabledDate={(d) => d.isAfter(dayjs(), "day")}
              />
              <Input
                allowClear
                prefix={<SearchOutlined />}
                placeholder="Search name or employee code"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                style={{ width: 240, maxWidth: "100%" }}
              />
              <Select
                allowClear
                placeholder="All hubs"
                value={hubFilter}
                onChange={setHubFilter}
                options={hubs}
                style={{ width: 170 }}
              />
              <Select<StatusFilter>
                value={statusFilter}
                onChange={setStatusFilter}
                style={{ width: 170 }}
                options={[
                  { value: "ALL", label: "All statuses" },
                  { value: "PRESENT", label: "Present" },
                  { value: "LATE", label: "Late" },
                  { value: "HALF_DAY", label: "Half day" },
                  { value: "ABSENT", label: "Absent" },
                  { value: "STILL_IN", label: "Still in" },
                  { value: "MISSED_OUT", label: "Never punched out" },
                ]}
              />
            </div>
          </Card>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 10, marginBottom: 12 }}>
            <Kpi icon={<TeamOutlined />} label="Employees" value={counts.people} color="#0891b2" active={statusFilter === "ALL"} onClick={() => setStatusFilter("ALL")} />
            <Kpi icon={<CheckCircleOutlined />} label="Present" value={counts.PRESENT} color="#16a34a" active={statusFilter === "PRESENT"} onClick={() => toggle("PRESENT")} />
            <Kpi icon={<ClockCircleOutlined />} label="Late" value={counts.LATE} color="#d97706" active={statusFilter === "LATE"} onClick={() => toggle("LATE")} />
            <Kpi icon={<FieldTimeOutlined />} label="Half day" value={counts.HALF_DAY} color="#ca8a04" active={statusFilter === "HALF_DAY"} onClick={() => toggle("HALF_DAY")} />
            <Kpi icon={<CloseCircleOutlined />} label="Absent" value={counts.ABSENT} color="#dc2626" active={statusFilter === "ABSENT"} onClick={() => toggle("ABSENT")} />
            <Kpi icon={<LoginOutlined />} label="Still in" value={counts.STILL_IN} color="#2563eb" active={statusFilter === "STILL_IN"} onClick={() => toggle("STILL_IN")} />
            <Kpi icon={<WarningOutlined />} label="Never punched out" value={counts.MISSED_OUT} color="#ea580c" active={statusFilter === "MISSED_OUT"} onClick={() => toggle("MISSED_OUT")} />
          </div>

          <Card styles={{ body: { padding: 0 } }}>
            {isError ? (
              <Alert type="error" showIcon message="Could not load attendance" style={{ margin: 16 }} />
            ) : isLoading ? (
              <div style={{ padding: 20 }}><Skeleton active paragraph={{ rows: 8 }} /></div>
            ) : visible.length === 0 ? (
              <Empty style={{ padding: 40 }} description={records.length === 0 ? "No attendance records for this range" : "Nothing matches these filters"} />
            ) : (
              <DataTable<AttendanceRecord>
                rowKey="id"
                dataSource={visible}
                columns={columns}
                pagination={{ pageSize: 20, showSizeChanger: false, showTotal: (total) => `${total} records` }}
                size="middle"
                scroll={{ x: "max-content" }}
              />
            )}
          </Card>
          {data && data.total > records.length ? (
            <Text type="secondary" style={{ display: "block", marginTop: 8, fontSize: 12 }}>
              Showing the latest {records.length} of {data.total} records. Narrow the date range to see the rest.
            </Text>
          ) : null}
        </>
      )}
    </div>
  );
}

// ── Calendar sub-view: one staff member, one month, each day as HR counts it ─

function StaffAttendanceCalendarPanel() {
  const [userId, setUserId] = useState<number | undefined>();
  const [month, setMonth] = useState<Dayjs>(() => dayjs().startOf("month"));

  const { data: employees = [], isLoading: loadingEmployees } = useQuery({
    queryKey: ["payroll-employees-picker"],
    queryFn: () => listPayrollEmployees(),
  });

  const { data, isLoading, isError } = useQuery({
    queryKey: ["staff-attendance-month", userId, month.format("YYYY-MM")],
    queryFn: () => getStaffAttendanceMonth(userId!, month.format("YYYY-MM")),
    enabled: !!userId,
  });

  return (
    <div>
      <Card size="small" style={{ marginBottom: 12 }} styles={{ body: { padding: 12 } }}>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <Select
            showSearch
            loading={loadingEmployees}
            placeholder="Select a staff member"
            style={{ width: 300, maxWidth: "100%" }}
            value={userId}
            onChange={setUserId}
            filterOption={(input, option) =>
              ((option?.label as string) ?? "").toLowerCase().includes(input.toLowerCase())
            }
            options={employees.map((e) => ({ value: e.id, label: `${e.name ?? "—"} · ${e.employeeCode ?? e.username ?? ""}` }))}
          />
          <MonthSwitcher value={month} onChange={setMonth} />
        </div>
      </Card>
      {!userId ? (
        <Card><Empty description="Select a staff member to see their month" /></Card>
      ) : isError ? (
        <Alert type="error" showIcon message="Could not load this employee's month" />
      ) : isLoading || !data ? (
        <Card><Skeleton active avatar paragraph={{ rows: 6 }} /></Card>
      ) : (
        <>
          <EmployeeHeader data={data} />
          <MonthKpis data={data} />
          <MonthCalendar key={`${data.employee.id}-${data.month}`} data={data} />
        </>
      )}
    </div>
  );
}

// ── Marking a day ────────────────────────────────────────────────────────────

type StaffMark = "FULL_DAY" | "HALF_DAY" | "ABSENT";

/** The three marks a super admin can put on a staff day, and how each reads. */
const MARK_META: Record<StaffMark, { tag: string; label: string; did: string; counts: string }> = {
  FULL_DAY: { tag: "Marked full", label: "Full day", did: "Marked as a full day", counts: "a full day" },
  HALF_DAY: { tag: "Marked half", label: "Half day", did: "Marked as a half day", counts: "a half day" },
  ABSENT: { tag: "Marked absent", label: "Absent", did: "Marked absent", counts: "absent (unpaid)" },
};

/**
 * Which mark a day already carries in effect, so the menu does not offer it
 * again. A late day is not yet a full day: marking it full forgives the late.
 */
function currentMark(r: AttendanceRecord): StaffMark | null {
  if (r.status === "LATE") return null;
  if (r.dayOverride && r.dayOverride in MARK_META) return r.dayOverride as StaffMark;
  if (r.status === "PRESENT") return "FULL_DAY";
  if (r.status === "HALF_DAY") return "HALF_DAY";
  return "ABSENT";
}

function markedTitle(r: AttendanceRecord): string {
  const meta = MARK_META[r.dayOverride as StaffMark];
  const when = r.dayOverrideAt ? ` on ${dayjs(r.dayOverrideAt).format("D MMM, h:mm A")}` : "";
  const why = r.dayOverrideNote ? ` — ${r.dayOverrideNote}` : "";
  return `${meta?.did ?? "Marked"} by a super admin${when}${why}`;
}

/**
 * Staff who told the office in advance they will be late, waiting for a yes or
 * a no. Approved, the day's late arrival is not counted and never becomes LOP.
 */
function LateInformsCard() {
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const { data = [] } = useQuery({ queryKey: ["staff-late-informs", "PENDING"], queryFn: () => listLateInforms("PENDING"), refetchInterval: 60_000 });
  const review = useMutation({
    mutationFn: (v: { id: number; decision: "APPROVE" | "REJECT" }) => reviewLateInform(v.id, v.decision),
    onSuccess: (_d, v) => {
      void message.success(v.decision === "APPROVE" ? "Approved — that late day will not count" : "Rejected");
      void queryClient.invalidateQueries({ queryKey: ["staff-late-informs"] });
      void queryClient.invalidateQueries({ queryKey: ["hra-attendance"] });
    },
    onError: (error) => void message.error(getApiErrorMessage(error, "Could not update the request")),
  });
  if (data.length === 0) return null;

  return (
    <Card size="small" style={{ marginBottom: 12 }} title={`Late informs waiting (${data.length})`}>
      <Space direction="vertical" style={{ width: "100%" }} size={8}>
        {data.map((row) => (
          <Row key={row.id} gutter={12} align="middle" wrap={false}>
            <Col flex="none"><Avatar size={28} src={row.user?.profilePhotoUrl ?? undefined}>{row.user?.name?.[0]}</Avatar></Col>
            <Col flex="auto" style={{ minWidth: 0 }}>
              <Text strong style={{ fontSize: 13 }}>{row.user?.name ?? `#${row.userId}`}</Text>
              <Text type="secondary" style={{ fontSize: 12 }}> · late on {dayjs(row.informDate).format("ddd, D MMM")}</Text>
              <div><Text style={{ fontSize: 12 }}>{row.reason}</Text></div>
            </Col>
            <Col flex="none">
              <Space>
                <Popconfirm title="Approve? This late day will not count." okText="Approve" onConfirm={() => review.mutate({ id: row.id, decision: "APPROVE" })}>
                  <Button size="small" type="primary" loading={review.isPending}>Approve</Button>
                </Popconfirm>
                <Button size="small" danger loading={review.isPending} onClick={() => review.mutate({ id: row.id, decision: "REJECT" })}>Reject</Button>
              </Space>
            </Col>
          </Row>
        ))}
      </Space>
    </Card>
  );
}

/**
 * Marks a short staff day full — someone who explained it in person — or takes
 * the mark off, handing the day back to its hours and the day rules. Shown to
 * a super admin only, on a day that has closed.
 */
function StaffDayMarkAction({ record }: { record: AttendanceRecord }) {
  const { message, modal } = App.useApp();
  const queryClient = useQueryClient();
  const mark = useMutation({
    mutationFn: (value: StaffMark | null) => setStaffDayOverride(record.id, value),
    onSuccess: (_, value) => {
      void message.success(value ? MARK_META[value].did : "Mark removed");
      void queryClient.invalidateQueries({ queryKey: ["hra-attendance"] });
      void queryClient.invalidateQueries({ queryKey: ["staff-attendance-month"] });
    },
    onError: (error) => void message.error(getApiErrorMessage(error, "Could not change this day")),
  });

  // Nothing to mark while the day is still open: it has no hours yet.
  if (stillIn(record)) return null;

  const now = currentMark(record);
  const confirm = (value: StaffMark | null) =>
    modal.confirm({
      title: value ? `Mark this day as ${MARK_META[value].label.toLowerCase()}?` : "Remove the mark?",
      content: value === "FULL_DAY" && record.status === "LATE"
        ? "The late arrival is forgiven: it will count as a full day in attendance and payroll, and not as a late day or LOP."
        : value
        ? `It will count as ${MARK_META[value].counts} in attendance and payroll.`
        : "The day goes back to being judged by the hours worked and the day rules.",
      okText: value ? MARK_META[value].label : "Remove",
      okButtonProps: value === "ABSENT" ? { danger: true } : undefined,
      onOk: () => mark.mutateAsync(value).catch(() => undefined),
    });

  const items = [
    ...(Object.keys(MARK_META) as StaffMark[])
      .filter((key) => key !== now || (record.dayOverride != null && record.dayOverride !== key))
      .map((key) => ({ key, label: MARK_META[key].label, danger: key === "ABSENT" })),
    ...(record.dayOverride ? [{ type: "divider" as const }, { key: "UNDO", label: "Remove mark" }] : []),
  ];

  return (
    <Dropdown
      trigger={["click"]}
      menu={{
        items,
        onClick: ({ key }) => confirm(key === "UNDO" ? null : (key as StaffMark)),
      }}
    >
      <Button size="small" loading={mark.isPending}>
        Mark as <DownOutlined />
      </Button>
    </Dropdown>
  );
}
