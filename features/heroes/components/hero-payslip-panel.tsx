"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert, App, Button, Card, DatePicker, Descriptions, Divider, Form, Input, InputNumber,
  Modal, Popconfirm, Select, Skeleton, Space, Statistic, Table, Tag, Typography,
  type TableProps,
} from "antd";
import {
  ArrowDownOutlined, ArrowUpOutlined, DollarOutlined, FileDoneOutlined,
} from "@ant-design/icons";
import dayjs from "dayjs";
import {
  getHeroPayslip, issueHeroPenalty, issueHeroBonus,
  type HeroPayslip,
  type HeroPayslipTransaction,
} from "../services/heroes-service";

const { Title, Text } = Typography;

const MONTH_NAMES = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

const TXN_TYPE_COLOR: Record<string, string> = {
  INCENTIVE_BONUS: "green",
  REFERRAL_BONUS: "cyan",
  BOOKING_EARNING: "blue",
  ADJUSTMENT: "geekblue",
  PENALTY: "red",
  WITHDRAWAL: "orange",
};

type HeroPayslipBooking = HeroPayslip["bookings"][number];
type AdjustmentKind = "PENALTY" | "BONUS";

interface Props {
  heroId: number;
  heroName?: string | null;
}

export function HeroPayslipPanel({ heroId, heroName }: Props) {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const now = new Date();
  const [year, setYear]   = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [bookingsOpen, setBookingsOpen] = useState(false);
  const [penaltyOpen, setPenaltyOpen] = useState(false);
  const [bonusOpen, setBonusOpen]     = useState(false);
  const [selectedBooking, setSelectedBooking] = useState<HeroPayslipBooking | null>(null);
  const [penaltyForm] = Form.useForm();
  const [bonusForm]   = Form.useForm();

  const key = ["hero-payslip", heroId, year, month];
  const { data, isLoading } = useQuery({
    queryKey: key,
    queryFn: () => getHeroPayslip(heroId, year, month),
  });

  function openAdjustment(kind: AdjustmentKind, booking: HeroPayslipBooking) {
    setSelectedBooking(booking);
    if (kind === "PENALTY") setPenaltyOpen(true);
    else setBonusOpen(true);
  }

  function closePenalty() {
    setPenaltyOpen(false);
    penaltyForm.resetFields();
  }

  function closeBonus() {
    setBonusOpen(false);
    bonusForm.resetFields();
  }

  const penaltyMut = useMutation({
    mutationFn: (vals: { reason: string; amount: number; bookingId: number; note?: string }) =>
      issueHeroPenalty(heroId, vals),
    onSuccess: () => {
      void message.success("Penalty issued");
      closePenalty();
      void qc.invalidateQueries({ queryKey: key });
    },
    onError: () => void message.error("Failed to issue penalty"),
  });

  const bonusMut = useMutation({
    mutationFn: (vals: { amount: number; bookingId: number; note?: string }) =>
      issueHeroBonus(heroId, vals),
    onSuccess: () => {
      void message.success("Bonus issued");
      closeBonus();
      void qc.invalidateQueries({ queryKey: key });
    },
    onError: () => void message.error("Failed to issue bonus"),
  });

  const columns: TableProps<HeroPayslipTransaction>["columns"] = [
    {
      title: "Date",
      dataIndex: "createdAt",
      width: 120,
      render: (d: string) => dayjs(d).format("DD MMM, h:mm A"),
    },
    {
      title: "Type",
      dataIndex: "type",
      width: 140,
      render: (t: string) => (
        <Tag color={TXN_TYPE_COLOR[t] ?? "default"}>
          {t.replace(/_/g, " ")}
        </Tag>
      ),
    },
    {
      title: "Description",
      dataIndex: "description",
      render: (d: string | null) => <Text style={{ fontSize: 12 }}>{d ?? "—"}</Text>,
    },
    {
      title: "Booking",
      dataIndex: "referenceId",
      width: 115,
      render: (id: number | null) => id ? <Tag>#{id}</Tag> : <Text type="secondary">—</Text>,
    },
    {
      title: "Amount",
      dataIndex: "amount",
      align: "right",
      width: 110,
      render: (amt: number, row) => (
        <Text
          strong
          style={{ color: row.type === "PENALTY" ? "#dc2626" : "#16a34a" }}
        >
          {row.type === "PENALTY" ? "–" : "+"}{inr(amt)}
        </Text>
      ),
    },
  ];

  const bookingColumns: TableProps<HeroPayslipBooking>["columns"] = [
    {
      title: "Booking",
      dataIndex: "bookingNo",
      width: 140,
      render: (bookingNo: string) => <Text strong>{bookingNo}</Text>,
    },
    {
      title: "Customer",
      dataIndex: "customerName",
      render: (name: string | null) => name ?? "Customer",
    },
    {
      title: "Date",
      dataIndex: "scheduledDate",
      width: 130,
      render: (date: string | null) => date ? dayjs(date).format("DD MMM YYYY") : "—",
    },
    {
      title: "Status",
      dataIndex: "status",
      width: 145,
      render: (status: string) => <Tag>{status.replace(/_/g, " ")}</Tag>,
    },
    {
      title: "Total",
      dataIndex: "payableTotal",
      align: "right",
      width: 110,
      render: (amount: number, booking) => (
        <span>
          {inr(amount)}
          {booking.isPackageVisit && <div><Tag style={{ margin: 0, fontSize: 10 }}>Package visit</Tag></div>}
        </span>
      ),
    },
    ...(data?.summary.isCommissionHero ? [{
      title: "Commission",
      dataIndex: "commission",
      align: "right" as const,
      width: 110,
      render: (amount: number | undefined) => amount ? <Text style={{ color: "var(--jf-success)" }}>{inr(amount)}</Text> : "—",
    }] : []),
    {
      title: "Penalty",
      dataIndex: "penalty",
      align: "right",
      width: 100,
      render: (amount: number | undefined) => amount ? <Text style={{ color: "var(--jf-danger)" }}>−{inr(amount)}</Text> : "—",
    },
    {
      title: "Action",
      width: 190,
      render: (_, booking) => (
        <Space size={6}>
          <Button
            size="small"
            danger
            icon={<ArrowDownOutlined />}
            onClick={() => openAdjustment("PENALTY", booking)}
          >
            Penalty
          </Button>
          <Button
            size="small"
            type="primary"
            icon={<ArrowUpOutlined />}
            onClick={() => openAdjustment("BONUS", booking)}
          >
            Bonus
          </Button>
        </Space>
      ),
    },
  ];

  return (
    <div>
      {/* Month picker + actions */}
      <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 16 }}>
        <DatePicker.MonthPicker
          value={dayjs(`${year}-${String(month).padStart(2, "0")}-01`)}
          onChange={(d) => {
            if (d) { setYear(d.year()); setMonth(d.month() + 1); }
          }}
          allowClear={false}
        />
        <div style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
          <Button
            icon={<DollarOutlined />}
            onClick={() => setBookingsOpen(true)}
          >
            Booking Adjustments
          </Button>
        </div>
      </div>

      {isLoading ? (
        <Skeleton active paragraph={{ rows: 6 }} />
      ) : !data ? (
        <Text type="secondary">No data</Text>
      ) : (
        <>
          {(data.summary.penaltiesNotCovered ?? 0) > 0 && (
            <Alert
              type="warning"
              showIcon
              style={{ marginBottom: 12 }}
              message={`Penalties are ${inr(data.summary.penaltiesNotCovered ?? 0)} more than this month's earnings`}
              description="Net payable cannot go below ₹0, so that part is not covered by this month's pay."
            />
          )}
          {/* Summary cards */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
              gap: 12,
              marginBottom: 20,
            }}
          >
            <Card size="small">
              <Statistic
                title={data.summary.isCommissionHero
                  ? `Commission Earned (${data.summary.commissionPercentage ?? 0}%)`
                  : "Monthly Salary"}
                value={data.summary.monthlySalary}
                prefix="₹"
                valueStyle={{ fontSize: 20 }}
              />
            </Card>
            <Card size="small">
              <Statistic
                title="Incentives Earned"
                value={data.summary.totalIncentives}
                prefix="₹"
                valueStyle={{ color: "var(--jf-success)", fontSize: 20 }}
              />
            </Card>
            <Card size="small">
              <Statistic
                title="Penalties"
                value={data.summary.totalPenalties}
                prefix="₹"
                valueStyle={{ color: "var(--jf-danger)", fontSize: 20 }}
              />
            </Card>
            <Card
              size="small"
              style={{ background: "color-mix(in srgb, var(--jf-success) 10%, transparent)", border: "1px solid color-mix(in srgb, var(--jf-success) 35%, transparent)" }}
            >
              <Statistic
                title="Net Payable"
                value={data.summary.netPay}
                prefix="₹"
                valueStyle={{ color: "var(--jf-success)", fontSize: 22, fontWeight: 700 }}
              />
            </Card>
            <Card size="small">
              <Statistic
                title="Completed Jobs"
                value={data.summary.completedBookings}
                suffix="bookings"
                valueStyle={{ fontSize: 18 }}
              />
            </Card>
          </div>

          {/* Payslip summary box */}
          <Card
            size="small"
            title={
              <Space>
                <FileDoneOutlined />
                <span>
                  Payslip — {MONTH_NAMES[month - 1]} {year} · {heroName ?? "Hero"}
                </span>
              </Space>
            }
            extra={<Tag color="purple">{data.hero.jobRoles.length ? data.hero.jobRoles.map((r) => r.name).join(", ") : "Hero"}</Tag>}
            style={{ marginBottom: 16 }}
          >
            <Descriptions size="small" column={2}>
              <Descriptions.Item label="Hub">{data.hero.hubName ?? "—"}</Descriptions.Item>
              <Descriptions.Item label="City">{data.hero.cityName ?? "—"}</Descriptions.Item>
              <Descriptions.Item label={data.summary.isCommissionHero ? "Commission Earned" : "Basic Salary"}>
                {inr(data.summary.monthlySalary)}
              </Descriptions.Item>
              <Descriptions.Item label="+ Incentives">{inr(data.summary.totalIncentives)}</Descriptions.Item>
              <Descriptions.Item label="− Penalties">{inr(data.summary.totalPenalties)}</Descriptions.Item>
              <Descriptions.Item label="= Net Pay">
                <Text strong style={{ color: "var(--jf-success)", fontSize: 15 }}>
                  {inr(data.summary.netPay)}
                </Text>
              </Descriptions.Item>
            </Descriptions>
          </Card>

          {/* Transaction ledger */}
          <Title level={5} style={{ marginBottom: 8 }}>
            Transaction Ledger ({data.transactions.length})
          </Title>
          <Table
            rowKey="id"
            size="small"
            dataSource={data.transactions}
            columns={columns}
            pagination={{ pageSize: 15, hideOnSinglePage: true }}
            scroll={{ y: 320 }}
            locale={{ emptyText: "No transactions this month" }}
          />
        </>
      )}

      <Modal
        open={bookingsOpen}
        onCancel={() => setBookingsOpen(false)}
        title={`${heroName ?? "Hero"} bookings`}
        footer={null}
        width={980}
        destroyOnHidden
      >
        <Table
          rowKey="id"
          size="small"
          dataSource={data?.bookings ?? []}
          columns={bookingColumns}
          pagination={{ pageSize: 8, showSizeChanger: false }}
          locale={{ emptyText: "No bookings found for this hero" }}
          scroll={{ x: data?.summary.isCommissionHero ? 1040 : 930 }}
        />
      </Modal>

      <Modal
        open={penaltyOpen}
        onCancel={closePenalty}
        title={selectedBooking ? `Penalty · ${selectedBooking.bookingNo}` : "Issue Penalty"}
        footer={null}
        destroyOnHidden
      >
        <Form
          form={penaltyForm}
          layout="vertical"
          onFinish={(vals) => {
            if (!selectedBooking) return;
            penaltyMut.mutate({ ...(vals as { reason: string; amount: number; note?: string }), bookingId: selectedBooking.id });
          }}
        >
          {selectedBooking && (
            <Card size="small" style={{ marginBottom: 12 }}>
              <Space direction="vertical" size={2}>
                <Text strong>{selectedBooking.customerName ?? "Customer"}</Text>
                <Text type="secondary">{selectedBooking.status.replace(/_/g, " ")} · {inr(selectedBooking.payableTotal)}</Text>
              </Space>
            </Card>
          )}
          <Form.Item name="reason" label="Reason" rules={[{ required: true }]}>
            <Select
              options={[
                { value: "MISBEHAVIOUR", label: "Misbehaviour with customer" },
                { value: "GROOMING",     label: "Poor uniform / grooming" },
                { value: "FRAUD",        label: "Fraudulent activity" },
                { value: "FAKE_GPS",     label: "Fake / mock GPS detected" },
                { value: "OTHER",        label: "Other" },
              ]}
            />
          </Form.Item>
          <Form.Item name="amount" label="Penalty Amount (₹)" rules={[{ required: true }]}>
            <InputNumber min={1} style={{ width: "100%" }} prefix="₹" />
          </Form.Item>
          <Form.Item name="note" label="Note (optional)">
            <Input placeholder="Brief description shown in the ledger" />
          </Form.Item>
          <Divider style={{ margin: "12px 0" }} />
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
            <Button onClick={closePenalty}>Cancel</Button>
            <Popconfirm
              title="Issue this penalty?"
              description="This will be deducted from the hero's pay."
              onConfirm={() => penaltyForm.submit()}
              okButtonProps={{ danger: true }}
              okText="Yes, issue"
            >
              <Button danger loading={penaltyMut.isPending} icon={<ArrowDownOutlined />}>
                Issue Penalty
              </Button>
            </Popconfirm>
          </div>
        </Form>
      </Modal>

      {/* Issue Bonus Modal */}
      <Modal
        open={bonusOpen}
        onCancel={closeBonus}
        title={selectedBooking ? `Bonus · ${selectedBooking.bookingNo}` : "Issue Bonus"}
        footer={null}
        destroyOnHidden
      >
        <Form
          form={bonusForm}
          layout="vertical"
          onFinish={(vals) => {
            if (!selectedBooking) return;
            bonusMut.mutate({ ...(vals as { amount: number; note?: string }), bookingId: selectedBooking.id });
          }}
        >
          {selectedBooking && (
            <Card size="small" style={{ marginBottom: 12 }}>
              <Space direction="vertical" size={2}>
                <Text strong>{selectedBooking.customerName ?? "Customer"}</Text>
                <Text type="secondary">{selectedBooking.status.replace(/_/g, " ")} · {inr(selectedBooking.payableTotal)}</Text>
              </Space>
            </Card>
          )}
          <Form.Item name="amount" label="Bonus Amount (₹)" rules={[{ required: true }]}>
            <InputNumber min={1} style={{ width: "100%" }} prefix="₹" />
          </Form.Item>
          <Form.Item name="note" label="Reason / Note" rules={[{ required: true }]}>
            <Input placeholder="e.g. Excellent work on this booking" />
          </Form.Item>
          <Divider style={{ margin: "12px 0" }} />
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
            <Button onClick={closeBonus}>Cancel</Button>
            <Button type="primary" loading={bonusMut.isPending} htmlType="submit" icon={<ArrowUpOutlined />}>
              Issue Bonus
            </Button>
          </div>
        </Form>
      </Modal>
    </div>
  );
}
