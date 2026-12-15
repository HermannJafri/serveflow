"use client";

import { useMemo, useState } from "react";
import { DataTable } from "@/components/shared/data-table";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert, App, Avatar, Button, Card, Col, DatePicker, Empty, Image, Popconfirm, Row, Segmented, Select, Skeleton, Space, Spin,
  Tag, Typography, type TableProps,
} from "antd";
import { getApiErrorMessage } from "@/lib/utils/errors";
import { CalendarOutlined, ClockCircleOutlined, EnvironmentOutlined, TableOutlined, UserOutlined } from "@ant-design/icons";
import dayjs, { type Dayjs } from "dayjs";
import apiClient from "@/services/api/client";
import { AttendanceRequests } from "./attendance-requests";
import {
  getHeroAttendanceMonth,
  listHeroAttendance,
  setAttendanceDayOverride,
  type HeroAttendanceRecord,
} from "../services/hero-hra-service";
import { listPayrollHeroes } from "@/features/payroll/services/payroll-service";
import { EmployeeHeader, MonthCalendar, MonthKpis, MonthSwitcher } from "./attendance-month";

const { Title, Text } = Typography;
const { RangePicker } = DatePicker;
const STATUS_COLOR: Record<string, string> = {
  PRESENT: "green",
  HALF_DAY: "gold",
  ABSENT: "red",
  UPCOMING: "default",
  ON_DUTY: "blue",
};

/**
 * Still punched in today, and not marked by the office: the day has no verdict
 * yet. Read by hours so far, a hero four hours in showed PRESENT (below the
 * half-day mark, so treated as simply present) while one eight hours in showed
 * HALF DAY — the one who had worked more looked worse. Present, half day or
 * absent is decided when they punch out.
 */
function isOnDuty(r: HeroAttendanceRecord): boolean {
  return !r.checkedOutAt && !r.overridden && dayjs(r.checkedInAt).isSame(dayjs(), "day");
}

function displayStatus(r: HeroAttendanceRecord): string {
  return isOnDuty(r) ? "ON_DUTY" : r.status ?? "PRESENT";
}

interface StateRow { id: number; name: string }
interface HubRow   { id: number; name: string; cityId: number; city?: { stateId: number } }

export function HeroAttendanceView({ hideHeader = false }: { hideHeader?: boolean } = {}) {
  const [viewMode, setViewMode] = useState<"table" | "calendar">("table");
  const [range, setRange] = useState<[Dayjs, Dayjs]>(() => [dayjs().startOf("day"), dayjs().endOf("day")]);
  const [fromDate, toDate] = range;
  const [stateFilter, setStateFilter] = useState<number | undefined>();
  const [hubFilter,   setHubFilter]   = useState<number | undefined>();

  const { data: states = [] } = useQuery({
    queryKey: ["states-active"],
    queryFn:  () => apiClient.get<{ data: StateRow[] }>("/geography/states", { params: { active: "true" } }).then((r) => r.data.data),
  });
  const { data: hubs = [] } = useQuery({
    queryKey: ["hubs-active"],
    queryFn:  () => apiClient.get<{ data: HubRow[] }>("/geography/hubs", { params: { active: "true" } }).then((r) => r.data.data),
  });

  const { data, isLoading } = useQuery({
    queryKey: ["hero-attendance", fromDate.format("YYYY-MM-DD"), toDate.format("YYYY-MM-DD")],
    queryFn:  () => listHeroAttendance({
      fromDate: fromDate.format("YYYY-MM-DD"),
      toDate:   toDate.format("YYYY-MM-DD"),
      limit:    500,
    }),
  });

  // Filter hubs by selected state for the hub dropdown
  const hubsForState = useMemo(() => {
    if (!stateFilter) return hubs;
    return hubs.filter((h) => h.city?.stateId === stateFilter);
  }, [hubs, stateFilter]);

  // Apply client-side state+hub filters to the records
  const filteredRecords = useMemo(() => {
    const all = data?.records ?? [];
    return all.filter((r) => {
      if (hubFilter && r.hub?.id !== hubFilter) return false;
      if (stateFilter) {
        const hubId = r.hub?.id;
        const hub = hubs.find((h) => h.id === hubId);
        if (hub?.city?.stateId !== stateFilter) return false;
      }
      return true;
    });
  }, [data, hubs, hubFilter, stateFilter]);

  const onDutyCount = filteredRecords.filter(isOnDuty).length;
  const presentCount = filteredRecords.filter((r) => displayStatus(r) === "PRESENT").length;
  const halfDayCount = filteredRecords.filter((r) => displayStatus(r) === "HALF_DAY").length;
  const uniqueHeroes = new Set(filteredRecords.map((r) => r.heroId)).size;

  const columns: TableProps<HeroAttendanceRecord>["columns"] = [
    {
      title: "Hero",
      fixed: "left",
      width: 220,
      render: (_, r) => (
        <Space direction="vertical" size={2}>
          <Space>
            <Avatar size={36} src={r.hero?.profilePhotoUrl ?? undefined} icon={<UserOutlined />} />
            <div>
              <Text strong style={{ fontSize: 13 }}>{r.hero?.name ?? `Hero #${r.heroId}`}</Text>
              <div><Text type="secondary" style={{ fontSize: 11 }}>{r.hero?.phone}</Text></div>
            </div>
          </Space>
          {r.cameOnApprovedLeave && (
            <Tag color="orange" style={{ marginTop: 2, fontSize: 10 }}>
              Came on approved {r.approvedLeaveType ?? ""} leave
            </Tag>
          )}
        </Space>
      ),
    },
    {
      title: "Photos",
      width: 140,
      render: (_, r) =>
        r.selfieUrl || r.checkOutSelfieUrl ? (
          <Space size={6}>
            {r.selfieUrl && (
              <div>
                <Image alt="Check-in photo" src={r.selfieUrl} width={44} height={44} style={{ objectFit: "cover", borderRadius: 6 }} />
                <div style={{ fontSize: 10, color: "var(--jf-text-secondary)" }}>In</div>
              </div>
            )}
            {r.checkOutSelfieUrl && (
              <div>
                <Image alt="Check-out photo" src={r.checkOutSelfieUrl} width={44} height={44} style={{ objectFit: "cover", borderRadius: 6 }} />
                <div style={{ fontSize: 10, color: "var(--jf-text-secondary)" }}>Out</div>
              </div>
            )}
          </Space>
        ) : <Text type="secondary">-</Text>,
    },
    { title: "Hub",  width: 140, render: (_, r) => r.hub?.name ?? "—" },
    { title: "Date", width: 130, render: (_, r) => dayjs(r.checkedInAt).format("DD MMM YYYY") },
    {
      title: "Status",
      width: 120,
      render: (_, r) => {
        const status = displayStatus(r);
        return (
          <Space direction="vertical" size={2}>
            <Tag color={STATUS_COLOR[status] ?? "default"}>{status.replace("_", " ")}</Tag>
            {status === "ON_DUTY" && (
              <Text type="secondary" style={{ fontSize: 11 }}>Decided at punch-out</Text>
            )}
            {r.checkoutReason === "EARLY_PUNCH_OUT_APPROVED" && !r.overridden && (
              <Text type="secondary" style={{ fontSize: 11 }}>Left early (approved)</Text>
            )}
            {r.punchOutMissed && !r.overridden && (
              <Text type="danger" style={{ fontSize: 11 }}>No punch-out</Text>
            )}
            {r.overridden && (
              <Text type="secondary" style={{ fontSize: 11 }}>
                Marked by office{r.dayOverrideNote ? ` — ${r.dayOverrideNote}` : ""}
              </Text>
            )}
          </Space>
        );
      },
    },
    {
      title: "Sign In / Out",
      width: 170,
      render: (_, r) => (
        <Space direction="vertical" size={2}>
          <span><ClockCircleOutlined /> In: {dayjs(r.checkedInAt).format("HH:mm")}</span>
          {r.punchOutMissed ? (
            <Text type="danger" style={{ fontSize: 12 }}>Punch-out missed</Text>
          ) : r.checkedOutAt ? (
            <span><ClockCircleOutlined /> Out: {dayjs(r.checkedOutAt).format("HH:mm")}</span>
          ) : (
            <Text type="secondary" style={{ fontSize: 12 }}>Not signed out</Text>
          )}
        </Space>
      ),
    },
    {
      title: "Worked",
      width: 115,
      render: (_, r) => {
        const minutes = r.workedMinutes ?? 0;
        const hm = (m: number) => `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`;
        // A day marked full counts the hero's scheduled hours; what was
        // actually worked stays beside it.
        if (r.overridden && r.dayOverride === "FULL_DAY" && (r.creditedMinutes ?? 0) > minutes) {
          return (
            <Space direction="vertical" size={0}>
              <span>{hm(r.creditedMinutes ?? 0)}</span>
              <Text type="secondary" style={{ fontSize: 11 }}>worked {hm(minutes)}</Text>
            </Space>
          );
        }
        // Punched in again after a punch-out: the time away is not work.
        if ((r.awayMinutes ?? 0) > 0) {
          return (
            <Space direction="vertical" size={0}>
              <span>{minutes > 0 ? hm(minutes) : "—"}</span>
              <Text type="secondary" style={{ fontSize: 11 }}>away {hm(r.awayMinutes ?? 0)}</Text>
            </Space>
          );
        }
        return minutes > 0 ? hm(minutes) : "—";
      },
    },
    {
      title: "Distance",
      dataIndex: "distanceMeters",
      width: 100,
      render: (d: number) => (
        <Tag icon={<EnvironmentOutlined />} color={d <= 500 ? "green" : "orange"}>{d}m</Tag>
      ),
    },
    {
      title: "Location",
      width: 220,
      render: (_, r) =>
        r.latitude != null && r.longitude != null ? (
          <a
            href={`https://www.google.com/maps?q=${r.latitude},${r.longitude}`}
            target="_blank"
            rel="noopener noreferrer"
            style={{ fontSize: 11 }}
          >
            {Number(r.latitude).toFixed(5)}, {Number(r.longitude).toFixed(5)}
          </a>
        ) : <Text type="secondary">—</Text>,
    },
    {
      title: "",
      width: 150,
      fixed: "right",
      render: (_, r) => <DayMarkAction record={r} />,
    },
  ];

  const clearFilters = () => {
    setStateFilter(undefined);
    setHubFilter(undefined);
    setRange([dayjs().startOf("day"), dayjs().endOf("day")]);
  };

  return (
    <div>
      {/* Laid out as Staff Attendance is: the title on the left, Records and
          the per-person calendar on the right. */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 16 }}>
        {!hideHeader ? (
          <div>
            <Title level={3} style={{ margin: 0 }}>Hero Attendance</Title>
            <Text type="secondary">Hub check-ins by heroes — selfie + GPS recorded each time they go online</Text>
          </div>
        ) : (
          <div>
            <Text strong style={{ fontSize: 16 }}>Hero Attendance</Text>
            <div><Text type="secondary">Every hero&apos;s check-ins, with a month view per hero</Text></div>
          </div>
        )}
        <Segmented
          value={viewMode}
          onChange={(v) => setViewMode(v as "table" | "calendar")}
          options={[
            { label: "Records", value: "table", icon: <TableOutlined /> },
            { label: "Hero calendar", value: "calendar", icon: <CalendarOutlined /> },
          ]}
        />
      </div>

      {viewMode === "calendar" ? (
        <HeroAttendanceCalendarPanel />
      ) : (
      <>
      {/* ── Filters ───────────────────────────────────────────────────── */}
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
              style={{ width: 200 }}
              value={hubFilter}
              onChange={setHubFilter}
              options={hubsForState.map((h) => ({ value: h.id, label: h.name }))}
            />
          </Col>
          <Col flex={1} />
          <Col>
            <a onClick={clearFilters} style={{ fontSize: 12 }}>Reset · today only</a>
          </Col>
        </Row>
      </Card>

      <AttendanceRequests />
      <Text type="secondary" style={{ display: "block", fontSize: 12, marginBottom: 12 }}>
        Full and half day hours are set on each shift: HR Admin → Payroll &amp; Policies → Work schedules.
      </Text>

      {/* ── Summary chips ─────────────────────────────────────────────── */}
      <div style={{ display: "flex", gap: 12, marginBottom: 16, flexWrap: "wrap" }}>
        <Card size="small" style={{ minWidth: 150 }}>
          <Text type="secondary" style={{ fontSize: 11 }}>On duty now</Text>
          <div><Text strong style={{ fontSize: 22, color: "var(--jf-info, #1677ff)" }}>{onDutyCount}</Text></div>
        </Card>
        <Card size="small" style={{ minWidth: 150 }}>
          <Text type="secondary" style={{ fontSize: 11 }}>Full days</Text>
          <div><Text strong style={{ fontSize: 22 }}>{presentCount}</Text></div>
        </Card>
        <Card size="small" style={{ minWidth: 150 }}>
          <Text type="secondary" style={{ fontSize: 11 }}>Half days</Text>
          <div><Text strong style={{ fontSize: 22, color: "var(--jf-warning)" }}>{halfDayCount}</Text></div>
        </Card>
        <Card size="small" style={{ minWidth: 150 }}>
          <Text type="secondary" style={{ fontSize: 11 }}>Unique heroes</Text>
          <div><Text strong style={{ fontSize: 22, color: "var(--jf-primary-text)" }}>{uniqueHeroes}</Text></div>
        </Card>
      </div>

      <Card styles={{ body: { padding: 0 } }}>
        {isLoading ? (
          <div style={{ display: "flex", justifyContent: "center", padding: 60 }}><Spin size="large" /></div>
        ) : filteredRecords.length === 0 ? (
          <div style={{ padding: 40 }}><Empty description="No hero attendance records for this filter" /></div>
        ) : (
          <DataTable<HeroAttendanceRecord>
            rowKey="id"
            dataSource={filteredRecords}
            columns={columns}
            pagination={{ pageSize: 20, showSizeChanger: false }}
            size="middle"
            scroll={{ x: 1150, y: "calc(100vh - 480px)" }}
            sticky
          />
        )}
      </Card>
      </>
      )}
    </div>
  );
}

// ── Calendar sub-view: one hero, one month, each day as pay counts it ──────

function HeroAttendanceCalendarPanel() {
  const [heroId, setHeroId] = useState<number | undefined>();
  const [month, setMonth] = useState<Dayjs>(() => dayjs().startOf("month"));

  const { data: heroes = [], isLoading: loadingHeroes } = useQuery({
    queryKey: ["payroll-heroes-picker"],
    queryFn: () => listPayrollHeroes(),
  });

  // The staff calendar's screen: who, the month's counts, and every day. The
  // server reads each day as hero pay does, so it matches the pay run.
  const { data, isLoading, isError } = useQuery({
    queryKey: ["hero-attendance-month", heroId, month.format("YYYY-MM")],
    queryFn: () => getHeroAttendanceMonth(heroId!, month.format("YYYY-MM")),
    enabled: !!heroId,
  });

  return (
    <div>
      <Card size="small" style={{ marginBottom: 12 }} styles={{ body: { padding: 12 } }}>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <Select
            showSearch
            loading={loadingHeroes}
            placeholder="Select a hero"
            style={{ width: 300, maxWidth: "100%" }}
            value={heroId}
            onChange={setHeroId}
            filterOption={(input, option) =>
              ((option?.label as string) ?? "").toLowerCase().includes(input.toLowerCase())
            }
            options={heroes.map((h) => ({ value: h.id, label: `${h.name ?? "—"} · ${h.phone ?? ""}` }))}
          />
          <MonthSwitcher value={month} onChange={setMonth} />
        </div>
      </Card>
      {!heroId ? (
        <Card><Empty description="Select a hero to see their month" /></Card>
      ) : isError ? (
        <Alert type="error" showIcon message="Could not load this hero's month" />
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

/**
 * Marks a short day as a full day — say a hero who explained the reason in
 * person — or takes the mark off again. A day marked full counts the hero's
 * scheduled hours.
 */
function DayMarkAction({ record }: { record: HeroAttendanceRecord }) {
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const mark = useMutation({
    mutationFn: (value: "FULL_DAY" | null) => setAttendanceDayOverride(record.id, value),
    onSuccess: (_, value) => {
      void message.success(value ? "Marked as a full day" : "Mark removed");
      void queryClient.invalidateQueries({ queryKey: ["hero-attendance"] });
    },
    onError: (error) => void message.error(getApiErrorMessage(error, "Could not change this day")),
  });

  const markFull = (
    <Popconfirm
      title="Mark this day as a full day?"
      description="It will count as a full day at the hero's scheduled hours."
      okText="Mark full day"
      onConfirm={() => mark.mutate("FULL_DAY")}
    >
      <Button size="small" type="primary" ghost loading={mark.isPending}>Mark full day</Button>
    </Popconfirm>
  );
  if (record.overridden) {
    // A half day set by the office — an approved late punch-in sets one — can
    // still be raised to a full day; it used to offer only Undo mark.
    return (
      <Space size={4} wrap>
        {record.dayOverride !== "FULL_DAY" && markFull}
        <Popconfirm
          title="Remove the office's mark?"
          description="The day goes back to being judged by the hours worked."
          okText="Remove"
          onConfirm={() => mark.mutate(null)}
        >
          <Button size="small" loading={mark.isPending}>Undo mark</Button>
        </Popconfirm>
      </Space>
    );
  }
  // Nothing to mark yet while they are still on duty, and nothing to raise on a full day.
  if (isOnDuty(record) || (record.status ?? "PRESENT") === "PRESENT") return null;
  return markFull;
}
