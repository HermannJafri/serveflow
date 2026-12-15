"use client";

import { useState } from "react";
import { DataTable } from "@/components/shared/data-table";
import { useQuery } from "@tanstack/react-query";
import {
  Avatar, Card, DatePicker, Empty, Image, Spin, Tag, Typography,
  type TableProps,
} from "antd";
import {
  CheckCircleOutlined, CloseCircleOutlined, EnvironmentOutlined, UserOutlined,
} from "@ant-design/icons";
import dayjs, { type Dayjs } from "dayjs";
import { listLoginLogs, type LoginLog } from "../services/hra-service";

const { Title, Text } = Typography;
const { RangePicker } = DatePicker;

const REASON_LABEL: Record<string, string> = {
  no_location:            "No location",
  outside_service_radius: "Outside service radius",
  no_hub_assigned:        "No hub assigned",
  error:                  "Error",
};

export function LoginLogsView({ hideHeader = false }: { hideHeader?: boolean } = {}) {
  const [range, setRange] = useState<[Dayjs, Dayjs]>(() => [dayjs().startOf("day"), dayjs().endOf("day")]);
  const [from, to] = range;

  const { data, isLoading } = useQuery({
    queryKey: ["hra-login-logs", from.format("YYYY-MM-DD"), to.format("YYYY-MM-DD")],
    queryFn:  () => listLoginLogs({
      fromDate: from.startOf("day").toISOString(),
      toDate:   to.endOf("day").toISOString(),
      limit:    300,
    }),
  });

  const logs = data?.logs ?? [];

  // Per-day summary chips (Today only when range collapses to single day)
  const isSingleDay = from.isSame(to, "day");
  const successCount  = logs.filter((l) => !l.blockedReason).length;
  const blockedCount  = logs.filter((l) =>  l.blockedReason).length;
  const uniqueUsers   = new Set(logs.map((l) => l.userId)).size;

  const cols: TableProps<LoginLog>["columns"] = [
    {
      title: "Time",
      dataIndex: "loggedInAt",
      width: 130,
      render: (t: string) => (
        <div>
          <Text style={{ fontSize: 13 }}>{dayjs(t).format("HH:mm:ss")}</Text>
          {!isSingleDay && <div><Text type="secondary" style={{ fontSize: 11 }}>{dayjs(t).format("DD MMM YYYY")}</Text></div>}
        </div>
      ),
    },
    {
      title: "User",
      render: (_, l) => (
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <Avatar src={l.selfieUrl ?? undefined} size={36} icon={<UserOutlined />} />
          <div>
            <Text strong style={{ fontSize: 13 }}>{l.user?.name ?? `#${l.userId}`}</Text>
            <div>
              <Text type="secondary" style={{ fontSize: 11 }}>
                {l.user?.employeeCode ?? l.user?.username ?? "—"}
              </Text>
            </div>
          </div>
        </div>
      ),
    },
    {
      title: "Selfie",
      width: 80,
      render: (_, l) => l.selfieUrl
        ? <Image alt="Sign-in photo" src={l.selfieUrl} width={48} height={48} style={{ objectFit: "cover", borderRadius: 6 }} />
        : <Tag>—</Tag>,
    },
    {
      title: "Hub",
      render: (_, l) => l.user?.hub?.name ?? <Tag>No hub</Tag>,
      width: 140,
    },
    {
      title: "Distance",
      width: 110,
      render: (_, l) => {
        if (l.hubDistanceMeters == null) return "—";
        const m = l.hubDistanceMeters;
        const within = l.user?.hub ? m <= l.user.hub.serviceRadiusMeters : true;
        return (
          <Tag icon={<EnvironmentOutlined />} color={within ? "green" : "red"}>
            {m < 1000 ? `${m}m` : `${(m / 1000).toFixed(2)}km`}
          </Tag>
        );
      },
    },
    {
      title: "Location",
      render: (_, l) =>
        l.latitude != null && l.longitude != null ? (
          <a
            href={`https://www.google.com/maps?q=${l.latitude},${l.longitude}`}
            target="_blank"
            rel="noopener noreferrer"
            style={{ fontSize: 11 }}
          >
            {Number(l.latitude).toFixed(5)}, {Number(l.longitude).toFixed(5)}
          </a>
        ) : <Text type="secondary">—</Text>,
    },
    {
      title: "Result",
      width: 200,
      render: (_, l) =>
        l.blockedReason ? (
          <Tag color="red" icon={<CloseCircleOutlined />}>
            BLOCKED — {REASON_LABEL[l.blockedReason] ?? l.blockedReason}
          </Tag>
        ) : l.attendanceMarked ? (
          <Tag color="green" icon={<CheckCircleOutlined />}>Attendance marked</Tag>
        ) : (
          <Tag color="purple" icon={<CheckCircleOutlined />}>Login OK (no hub)</Tag>
        ),
    },
  ];

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
        {!hideHeader && (
          <div>
            <Title level={3} style={{ margin: 0 }}>Login Audit Log</Title>
            <Text type="secondary">Every login attempt — selfie, location and result</Text>
          </div>
        )}
        <RangePicker
          value={range}
          onChange={(v) => v && v[0] && v[1] && setRange([v[0], v[1]])}
          format="DD MMM YYYY"
          allowClear={false}
        />
      </div>

      <div style={{ display: "flex", gap: 12, marginBottom: 16, flexWrap: "wrap" }}>
        <Card size="small" style={{ minWidth: 140 }}>
          <Text type="secondary" style={{ fontSize: 11 }}>Total attempts</Text>
          <div><Text strong style={{ fontSize: 22 }}>{logs.length}</Text></div>
        </Card>
        <Card size="small" style={{ minWidth: 140 }}>
          <Text type="secondary" style={{ fontSize: 11 }}>Successful</Text>
          <div><Text strong style={{ fontSize: 22, color: "var(--jf-success)" }}>{successCount}</Text></div>
        </Card>
        <Card size="small" style={{ minWidth: 140 }}>
          <Text type="secondary" style={{ fontSize: 11 }}>Blocked</Text>
          <div><Text strong style={{ fontSize: 22, color: "var(--jf-danger)" }}>{blockedCount}</Text></div>
        </Card>
        <Card size="small" style={{ minWidth: 140 }}>
          <Text type="secondary" style={{ fontSize: 11 }}>Unique users</Text>
          <div><Text strong style={{ fontSize: 22 }}>{uniqueUsers}</Text></div>
        </Card>
      </div>

      <Card>
        {isLoading ? <div style={{ textAlign: "center", padding: 60 }}><Spin size="large" /></div> :
         logs.length === 0 ? <Empty description="No login attempts in this range" /> : (
          <DataTable<LoginLog>
            rowKey="id"
            dataSource={logs}
            columns={cols}
            pagination={{ pageSize: 25, showSizeChanger: false }}
            size="middle"
          />
        )}
      </Card>
    </div>
  );
}
