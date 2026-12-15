"use client";

import {
  Avatar, Card, Col, Descriptions, Empty, Progress, Row, Spin, Tabs,
  Tag, Typography, type TableProps,
} from "antd";
import { UserOutlined } from "@ant-design/icons";
import { DataTable } from "@/components/shared/data-table";
import { useQuery } from "@tanstack/react-query";
import dayjs from "dayjs";
import { getEmployeeProfile, type EmployeeProfile } from "../services/hra-service";
import { listBalances, type LeaveBalance } from "@/features/leave-balance/services/leave-balance-service";

const { Title, Text } = Typography;

const STATUS_COLOR: Record<string, string> = {
  PRESENT: "green", LATE: "orange", HALF_DAY: "blue", ABSENT: "red",
};
const LEAVE_STATUS_COLOR: Record<string, string> = {
  PENDING: "processing", APPROVED: "success", REJECTED: "error", CANCELLED: "default",
};

export function EmployeeProfileView({ employeeId }: { employeeId: number }) {
  const { data, isLoading } = useQuery({
    queryKey: ["hra-employee-profile", employeeId],
    queryFn:  () => getEmployeeProfile(employeeId),
  });

  // Leave runs April to March: the year is the one its April falls in.
  const year = new Date().getMonth() >= 3 ? new Date().getFullYear() : new Date().getFullYear() - 1;
  const { data: balances = [] } = useQuery({
    queryKey: ["leave-balances", "EMPLOYEE", employeeId, year],
    queryFn:  () => listBalances("EMPLOYEE", employeeId, year),
  });

  if (isLoading || !data) return <div style={{ textAlign: "center", padding: 80 }}><Spin size="large" /></div>;

  return (
    <div>
      <HeaderCard profile={data} />
      <Tabs defaultActiveKey="overview" style={{ marginTop: 16 }} items={[
        { key: "overview",   label: "Overview",   children: <OverviewTab profile={data} balances={balances} /> },
        { key: "attendance", label: "Attendance", children: <AttendanceTab profile={data} /> },
        { key: "leaves",     label: "Leaves",     children: <LeavesTab profile={data} balances={balances} /> },
        { key: "payroll",    label: "Payroll",    children: <PayrollTab profile={data} /> },
      ]} />
    </div>
  );
}

function HeaderCard({ profile }: { profile: EmployeeProfile }) {
  const { user } = profile;
  return (
    <Card>
      <Row gutter={16} align="middle">
        <Col><Avatar size={80} src={user.profilePhotoUrl ?? undefined} icon={<UserOutlined />} /></Col>
        <Col flex={1}>
          <Title level={3} style={{ margin: 0 }}>{user.name}</Title>
          <Text type="secondary">{user.designation ?? "—"} · {user.department ?? "—"}</Text>
          <div style={{ marginTop: 6 }}>
            <Tag color="purple">{user.role}</Tag>
            {user.hub && <Tag color="purple">{user.hub.name}</Tag>}
            {!user.isActive && <Tag color="red">Inactive</Tag>}
          </div>
        </Col>
        <Col>
          {user.monthlySalary != null && (
            <div style={{ textAlign: "right" }}>
              <Text type="secondary" style={{ fontSize: 11 }}>Monthly Salary</Text>
              <div><Text strong style={{ fontSize: 20, color: "var(--jf-primary-text)" }}>₹{Number(user.monthlySalary).toLocaleString("en-IN")}</Text></div>
            </div>
          )}
        </Col>
      </Row>
    </Card>
  );
}

function OverviewTab({ profile, balances }: { profile: EmployeeProfile; balances: LeaveBalance[] }) {
  const { user } = profile;
  return (
    <Row gutter={16}>
      <Col xs={24} md={14}>
        <Card title="Personal & Job Details" size="small">
          <Descriptions column={2} size="small" bordered>
            <Descriptions.Item label="Employee Code">{user.employeeCode ?? "—"}</Descriptions.Item>
            <Descriptions.Item label="Username">{user.username}</Descriptions.Item>
            <Descriptions.Item label="Email">{user.email ?? "—"}</Descriptions.Item>
            <Descriptions.Item label="Phone">{user.phone ?? "—"}</Descriptions.Item>
            <Descriptions.Item label="Date of Birth">{user.dateOfBirth ? dayjs(user.dateOfBirth).format("DD MMM YYYY") : "—"}</Descriptions.Item>
            <Descriptions.Item label="Joining Date">{user.joiningDate ? dayjs(user.joiningDate).format("DD MMM YYYY") : "—"}</Descriptions.Item>
            <Descriptions.Item label="City">{user.city?.name ?? "—"}</Descriptions.Item>
            <Descriptions.Item label="Hub">{user.hub?.name ?? "—"}</Descriptions.Item>
            <Descriptions.Item label="Address" span={2}>{user.address ?? "—"}</Descriptions.Item>
            <Descriptions.Item label="Last Login" span={2}>{user.lastLoginAt ? dayjs(user.lastLoginAt).format("DD MMM YYYY, HH:mm") : "Never"}</Descriptions.Item>
          </Descriptions>
        </Card>
      </Col>
      <Col xs={24} md={10}>
        <Card title={`Leave Balance — ${new Date().getFullYear()}`} size="small">
          {balances.length === 0 ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} /> :
            balances.map((b) => {
              const used = Number(b.used);
              const allotted = Number(b.allotted);
              const remaining = Math.max(0, allotted - used);
              const pct = allotted > 0 ? (used / allotted) * 100 : 0;
              return (
                <div key={b.id} style={{ marginBottom: 12 }}>
                  <Row>
                    <Col flex={1}><Text strong>{b.type}</Text></Col>
                    <Col><Text type="secondary">{remaining} of {allotted} left</Text></Col>
                  </Row>
                  <Progress percent={pct} showInfo={false} strokeColor={pct > 80 ? "#dc2626" : "#16a34a"} />
                </div>
              );
            })
          }
        </Card>
      </Col>
    </Row>
  );
}

function AttendanceTab({ profile }: { profile: EmployeeProfile }) {
  const cols: TableProps<typeof profile.recentAttendance[number]>["columns"] = [
    { title: "Date",      dataIndex: "attendanceDate", render: (d: string) => dayjs(d).format("DD MMM YYYY") },
    { title: "Check-In",  dataIndex: "checkInAt",       render: (d: string) => dayjs(d).format("HH:mm") },
    { title: "Check-Out", dataIndex: "checkOutAt",      render: (d: string | null) => d ? dayjs(d).format("HH:mm") : <Tag>—</Tag> },
    { title: "Distance",  dataIndex: "hubDistanceMeters", render: (m: number | null) => m != null ? `${m}m` : "—" },
    { title: "Status",    dataIndex: "status",          render: (s: string) => <Tag color={STATUS_COLOR[s]}>{s}</Tag> },
  ];
  return (
    <Card>
      {profile.recentAttendance.length === 0 ? <Empty /> :
        <DataTable rowKey="id" size="middle" pagination={{ pageSize: 15 }} columns={cols} dataSource={profile.recentAttendance} />}
    </Card>
  );
}

function LeavesTab({ profile, balances }: { profile: EmployeeProfile; balances: LeaveBalance[] }) {
  const cols: TableProps<typeof profile.recentLeaves[number]>["columns"] = [
    { title: "Type",   dataIndex: "type", render: (t: string) => <Tag>{t}</Tag> },
    { title: "From",   dataIndex: "fromDate", render: (d: string) => dayjs(d).format("DD MMM YYYY") },
    { title: "To",     dataIndex: "toDate",   render: (d: string) => dayjs(d).format("DD MMM YYYY") },
    { title: "Reason", dataIndex: "reason", ellipsis: true },
    { title: "Status", dataIndex: "status", render: (s: string) => <Tag color={LEAVE_STATUS_COLOR[s]}>{s}</Tag> },
    { title: "Reviewed By", render: (_, l) => l.reviewedBy?.name ?? "—" },
  ];
  return (
    <>
      <Row gutter={16} style={{ marginBottom: 16 }}>
        {balances.map((b) => {
          const used = Number(b.used);
          const allotted = Number(b.allotted);
          return (
            <Col key={b.id} xs={12} sm={8} md={4}>
              <Card size="small">
                <Text type="secondary" style={{ fontSize: 11 }}>{b.type}</Text>
                <div><Text strong style={{ fontSize: 18 }}>{Math.max(0, allotted - used)}/{allotted}</Text></div>
              </Card>
            </Col>
          );
        })}
      </Row>
      <Card>
        {profile.recentLeaves.length === 0 ? <Empty /> :
          <DataTable rowKey="id" size="middle" pagination={{ pageSize: 10 }} columns={cols} dataSource={profile.recentLeaves} />}
      </Card>
    </>
  );
}

function PayrollTab({ profile }: { profile: EmployeeProfile }) {
  const cols: TableProps<typeof profile.recentPayslips[number]>["columns"] = [
    { title: "Period",  render: (_, p) => `${dayjs().month(p.month - 1).format("MMM")} ${p.year}` },
    { title: "Basic",       dataIndex: "basicSalary",     render: (v: number) => `₹${Number(v).toLocaleString("en-IN")}` },
    { title: "Allowances",  dataIndex: "allowancesTotal", render: (v: number) => `₹${Number(v).toLocaleString("en-IN")}` },
    { title: "Deductions",  dataIndex: "deductionsTotal", render: (v: number) => `₹${Number(v).toLocaleString("en-IN")}` },
    { title: "Net Salary",  dataIndex: "netSalary",       render: (v: number) => <Text strong>₹{Number(v).toLocaleString("en-IN")}</Text> },
    { title: "Attendance",  render: (_, p) => `${p.presentDays}/${p.workingDays}` },
    { title: "Generated",   dataIndex: "createdAt",       render: (d: string) => dayjs(d).format("DD MMM YYYY") },
    { title: "",            render: (_, p) => <a href={`/hra/payroll/payslips/${p.id}`} target="_blank">View</a> },
  ];
  return (
    <Card>
      {profile.recentPayslips.length === 0 ? <Empty description="No payslips generated yet" /> :
        <DataTable rowKey="id" size="middle" pagination={false} columns={cols} dataSource={profile.recentPayslips} />}
    </Card>
  );
}
