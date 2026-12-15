"use client";

import { PRODUCT_NAME } from "@/constants/product";
import { Card, Col, Divider, Row, Typography } from "antd";
import dayjs from "dayjs";
import type { Payslip } from "../services/payroll-service";

const { Title, Text } = Typography;

interface ComponentSnapshot { name: string; type: "ALLOWANCE" | "DEDUCTION"; amount: number }

export function PayslipDocument({ slip }: { slip: Payslip }) {
  const components: ComponentSnapshot[] = (() => {
    try { return JSON.parse(slip.componentsJson) as ComponentSnapshot[]; } catch { return []; }
  })();
  const allowances = components.filter((c) => c.type === "ALLOWANCE");
  const deductions = components.filter((c) => c.type === "DEDUCTION");

  const monthName = dayjs().month(slip.month - 1).format("MMMM");

  return (
    <Card>
      <div style={{ textAlign: "center" }}>
        <Title level={3} style={{ margin: 0, color: "var(--jf-primary-text)" }}>{PRODUCT_NAME}</Title>
        <Text type="secondary">Payslip — {monthName} {slip.year}</Text>
      </div>
      <Divider />

      <Row gutter={16}>
        <Col span={12}><Text type="secondary">Subject Type</Text><div><Text strong>{slip.subjectType}</Text></div></Col>
        <Col span={12}><Text type="secondary">Subject ID</Text><div><Text strong>#{slip.subjectId}</Text></div></Col>
        <Col span={12} style={{ marginTop: 8 }}><Text type="secondary">Generated</Text><div><Text strong>{dayjs(slip.createdAt).format("DD MMM YYYY")}</Text></div></Col>
        <Col span={12} style={{ marginTop: 8 }}><Text type="secondary">Attendance</Text><div><Text strong>{slip.presentDays} / {slip.workingDays} days</Text></div></Col>
      </Row>

      <Divider />

      <Row gutter={24}>
        <Col span={12}>
          <Title level={5} style={{ color: "var(--jf-success)" }}>Earnings</Title>
          <Row><Col span={12}>Basic Salary</Col><Col span={12} style={{ textAlign: "right" }}>₹{Number(slip.basicSalary).toLocaleString("en-IN")}</Col></Row>
          {allowances.map((a, i) => (
            <Row key={i}><Col span={12}>{a.name}</Col><Col span={12} style={{ textAlign: "right" }}>₹{Number(a.amount).toLocaleString("en-IN")}</Col></Row>
          ))}
          <Divider style={{ margin: "10px 0" }} />
          <Row><Col span={12}><Text strong>Gross Earnings</Text></Col><Col span={12} style={{ textAlign: "right" }}><Text strong>₹{(Number(slip.basicSalary) + Number(slip.allowancesTotal)).toLocaleString("en-IN")}</Text></Col></Row>
        </Col>
        <Col span={12}>
          <Title level={5} style={{ color: "var(--jf-danger)" }}>Deductions</Title>
          {deductions.length === 0 && <Text type="secondary">— None —</Text>}
          {deductions.map((d, i) => (
            <Row key={i}><Col span={12}>{d.name}</Col><Col span={12} style={{ textAlign: "right" }}>₹{Number(d.amount).toLocaleString("en-IN")}</Col></Row>
          ))}
          <Divider style={{ margin: "10px 0" }} />
          <Row><Col span={12}><Text strong>Total Deductions</Text></Col><Col span={12} style={{ textAlign: "right" }}><Text strong>₹{Number(slip.deductionsTotal).toLocaleString("en-IN")}</Text></Col></Row>
        </Col>
      </Row>

      <Divider />
      <Row>
        <Col span={12}><Title level={4} style={{ margin: 0 }}>Net Salary</Title></Col>
        <Col span={12} style={{ textAlign: "right" }}>
          <Title level={3} style={{ margin: 0, color: "var(--jf-primary-text)" }}>₹{Number(slip.netSalary).toLocaleString("en-IN")}</Title>
        </Col>
      </Row>

      {slip.notes && (
        <>
          <Divider />
          <Text type="secondary">Notes: {slip.notes}</Text>
        </>
      )}
    </Card>
  );
}
