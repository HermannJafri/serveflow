"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, App, Avatar, Button, Card, Input, Segmented, Skeleton, Switch, Tag, Tooltip, Typography, type TableProps } from "antd";
import { CalendarOutlined, CheckCircleOutlined, ClockCircleOutlined, QuestionCircleOutlined, SearchOutlined, TeamOutlined, ToolOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { DataTable } from "@/components/shared/data-table";
import { getApiErrorMessage } from "@/lib/utils/errors";
import {
  listLeaveEligibility,
  setHeroLeaveEligibilityOverride,
  setLeaveEligibilityOverride,
  type LeaveEligibility,
} from "../services/hra-service";

const { Text } = Typography;

type Filter = "ALL" | "ELIGIBLE" | "NOT_ELIGIBLE" | "NO_DATE" | "MANUAL";
type Audience = "STAFF" | "HEROES";

/** One person on the screen, staff member or hero. */
interface Row extends Omit<LeaveEligibility, "message"> {
  id: number;
  name: string | null;
  subtitle: string;
  profilePhotoUrl: string | null;
  searchText: string;
}

const fmt = (date: string | null) => (date ? dayjs(date).format("DD MMM YYYY") : "—");

/**
 * Leave Eligibility (super admin): who may apply for leave.
 *
 * The rule is six months in, for staff from their joining date and for heroes
 * from when they joined Jiffit (their old-system signup, or the day they were
 * verified). Each row's switch is whether that person can apply now. Turning
 * it against the rule records an override — Allowed or Blocked by an admin —
 * and "Follow rule" hands them back to the six months.
 */
export function LeaveEligibilityView() {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const [audience, setAudience] = useState<Audience>("STAFF");
  const [filter, setFilter] = useState<Filter>("ALL");
  const [search, setSearch] = useState("");

  const { data, isLoading, isError } = useQuery({ queryKey: ["leave-eligibility"], queryFn: listLeaveEligibility });

  const save = useMutation({
    mutationFn: ({ id, override }: { id: number; override: "ALLOW" | "BLOCK" | null }) =>
      audience === "HEROES" ? setHeroLeaveEligibilityOverride(id, override) : setLeaveEligibilityOverride(id, override),
    onSuccess: () => {
      void message.success("Leave eligibility updated");
      void qc.invalidateQueries({ queryKey: ["leave-eligibility"] });
      void qc.invalidateQueries({ queryKey: ["my-leave-eligibility"] });
    },
    onError: (err) => void message.error(getApiErrorMessage(err, "Could not update leave eligibility")),
  });

  const allRows = useMemo<Row[]>(() => {
    if (audience === "HEROES") {
      return (data?.heroes?.heroes ?? []).map((hero) => ({
        ...hero,
        subtitle: [hero.phone, hero.hub].filter(Boolean).join(" · "),
        searchText: [hero.name, hero.phone, hero.hub].filter(Boolean).join(" ").toLowerCase(),
      }));
    }
    return (data?.employees ?? []).map((employee) => ({
      ...employee,
      subtitle: [employee.employeeCode, employee.designation ?? employee.role, employee.hub].filter(Boolean).join(" · "),
      searchText: [employee.name, employee.employeeCode, employee.designation].filter(Boolean).join(" ").toLowerCase(),
    }));
  }, [data, audience]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allRows.filter((row) => {
      if (q && !row.searchText.includes(q)) return false;
      if (filter === "ELIGIBLE") return row.eligible;
      if (filter === "NOT_ELIGIBLE") return !row.eligible;
      if (filter === "NO_DATE") return !row.joiningDate;
      if (filter === "MANUAL") return row.override != null;
      return true;
    });
  }, [allRows, filter, search]);

  // The switch shows whether they can apply now; flipping it against the rule
  // is an override, flipping it back to what the rule says clears one.
  const toggle = (row: Row, allow: boolean) => {
    const override = allow === row.ruleEligible ? null : allow ? "ALLOW" : "BLOCK";
    save.mutate({ id: row.id, override });
  };

  const ruleTag = (row: Row) => {
    if (!row.joiningDate) return <Tag color="orange" icon={<QuestionCircleOutlined />}>No joining date</Tag>;
    if (row.ruleEligible) return <Tag color="green" icon={<CheckCircleOutlined />}>6+ months</Tag>;
    return <Tag color="gold" icon={<ClockCircleOutlined />}>Under {data?.months ?? 6} months</Tag>;
  };

  const heroes = audience === "HEROES";
  const columns: TableProps<Row>["columns"] = [
    {
      title: heroes ? "Hero" : "Employee",
      render: (_, row) => (
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <Avatar src={row.profilePhotoUrl ?? undefined} size={34} style={{ background: "var(--jf-primary)" }}>{row.name?.[0]}</Avatar>
          <div>
            <Text strong style={{ fontSize: 13 }}>{row.name ?? "No name"}</Text>
            <div>
              <Text type="secondary" style={{ fontSize: 11 }}>{row.subtitle}</Text>
            </div>
          </div>
        </div>
      ),
    },
    {
      title: heroes ? "Joined" : "Joining date",
      dataIndex: "joiningDate",
      width: 130,
      sorter: (a, b) => (a.joiningDate ?? "").localeCompare(b.joiningDate ?? ""),
      render: (value: string | null) => (value ? fmt(value) : <Text type="warning">Not set</Text>),
    },
    {
      title: "Eligible from",
      dataIndex: "eligibleFrom",
      width: 130,
      render: (value: string | null) => fmt(value),
    },
    { title: "Rule", width: 150, render: (_, row) => ruleTag(row) },
    {
      title: "Can apply for leave",
      width: 230,
      render: (_, row) => (
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <Switch
            checked={row.eligible}
            loading={save.isPending && save.variables?.id === row.id}
            onChange={(allow) => toggle(row, allow)}
            checkedChildren="Yes"
            unCheckedChildren="No"
          />
          {row.override ? (
            <>
              <Tooltip title="Set by an admin, over the six-months rule">
                <Tag color={row.override === "ALLOW" ? "blue" : "red"} icon={<ToolOutlined />} style={{ margin: 0 }}>
                  {row.override === "ALLOW" ? "Allowed by admin" : "Blocked by admin"}
                </Tag>
              </Tooltip>
              <Button size="small" type="link" style={{ padding: 0 }} onClick={() => save.mutate({ id: row.id, override: null })}>
                Follow rule
              </Button>
            </>
          ) : null}
        </div>
      ),
    },
  ];

  const summary = heroes
    ? (data?.heroes?.summary ? { ...data.heroes.summary, noJoiningDate: 0 } : undefined)
    : data?.summary;
  const kpi = (icon: React.ReactNode, label: string, value: number | undefined, color: string, onClick: () => void, active: boolean) => (
    <Card size="small" hoverable onClick={onClick} styles={{ body: { padding: 12 } }} style={{ borderColor: active ? color : undefined }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <div style={{ width: 34, height: 34, borderRadius: 9, display: "grid", placeItems: "center", background: `${color}1f`, color, fontSize: 16 }}>{icon}</div>
        <div>
          <Text type="secondary" style={{ fontSize: 12 }}>{label}</Text>
          <div style={{ fontSize: 19, fontWeight: 650, lineHeight: 1.2 }}>{value ?? "—"}</div>
        </div>
      </div>
    </Card>
  );

  return (
    <div>
      <div style={{ marginBottom: 12, display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
        <div>
          <Text strong style={{ fontSize: 16 }}>Leave Eligibility</Text>
          <div>
            <Text type="secondary">
              {heroes
                ? `Heroes can apply for leave after ${data?.months ?? 6} months from their joining date. Use the switch to allow or block someone regardless.`
                : `Employees can apply for leave after ${data?.months ?? 6} months with the company, from their joining date. Use the switch to allow or block someone regardless.`}
            </Text>
          </div>
        </div>
        <Segmented<Audience>
          value={audience}
          onChange={(value) => { setAudience(value); setFilter("ALL"); }}
          options={[{ label: "Staff", value: "STAFF" }, { label: "Heroes", value: "HEROES" }]}
        />
      </div>

      {isError ? <Alert type="error" showIcon message="Could not load leave eligibility" style={{ marginBottom: 12 }} /> : null}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(170px, 1fr))", gap: 10, marginBottom: 12 }}>
        {kpi(<TeamOutlined />, heroes ? "Heroes" : "Employees", summary?.total, "#0891b2", () => setFilter("ALL"), filter === "ALL")}
        {kpi(<CheckCircleOutlined />, "Can apply", summary?.eligible, "#16a34a", () => setFilter("ELIGIBLE"), filter === "ELIGIBLE")}
        {kpi(<ClockCircleOutlined />, "Cannot apply", summary ? summary.total - summary.eligible : undefined, "#d97706", () => setFilter("NOT_ELIGIBLE"), filter === "NOT_ELIGIBLE")}
        {!heroes ? kpi(<CalendarOutlined />, "No joining date", summary?.noJoiningDate, "#ea580c", () => setFilter("NO_DATE"), filter === "NO_DATE") : null}
        {kpi(<ToolOutlined />, "Set by admin", summary?.overridden, "#2563eb", () => setFilter("MANUAL"), filter === "MANUAL")}
      </div>

      <Card size="small" style={{ marginBottom: 12 }} styles={{ body: { padding: 12 } }}>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <Input
            allowClear
            prefix={<SearchOutlined />}
            placeholder={heroes ? "Search name, phone or hub" : "Search name, code or designation"}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ width: 260, maxWidth: "100%" }}
          />
          <Segmented<Filter>
            value={filter}
            onChange={setFilter}
            options={[
              { label: "All", value: "ALL" },
              { label: "Can apply", value: "ELIGIBLE" },
              { label: "Cannot apply", value: "NOT_ELIGIBLE" },
              ...(heroes ? [] : [{ label: "No joining date", value: "NO_DATE" as const }]),
              { label: "Set by admin", value: "MANUAL" },
            ]}
          />
        </div>
      </Card>

      <Card styles={{ body: { padding: 0 } }}>
        {isLoading ? (
          <div style={{ padding: 20 }}><Skeleton active paragraph={{ rows: 6 }} /></div>
        ) : (
          <DataTable<Row>
            rowKey="id"
            dataSource={rows}
            columns={columns}
            size="middle"
            pagination={{ pageSize: 20, showSizeChanger: false, hideOnSinglePage: true }}
            scroll={{ x: "max-content" }}
          />
        )}
      </Card>
      {!heroes && summary && summary.noJoiningDate > 0 ? (
        <Text type="secondary" style={{ display: "block", marginTop: 8, fontSize: 12 }}>
          Employees without a joining date cannot apply until HR records one (Employees → edit), or you allow them here.
        </Text>
      ) : null}
      {heroes ? (
        <Text type="secondary" style={{ display: "block", marginTop: 8, fontSize: 12 }}>
          A hero who cannot apply is told why in the hero app when they try.
        </Text>
      ) : null}
    </div>
  );
}
