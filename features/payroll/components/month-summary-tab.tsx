"use client";

import { useMemo, useState } from "react";
import { Alert, App, Button, Card, DatePicker, Space, Table, Tag, Typography } from "antd";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import dayjs from "dayjs";
import {
  generateMonthPayslips, listPayrollEmployees, listPayrollHeroes, listPayslips,
  type Payslip, type PayrollSubjectRow, type PayrollSubjectType,
} from "../services/payroll-service";

const { Text, Title } = Typography;

const money = (value: number) => `₹${value.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

interface Row {
  key: string;
  name: string;
  type: PayrollSubjectType;
  basicSalary: number;
  allowancesTotal: number;
  deductionsTotal: number;
  netSalary: number;
}

/**
 * What the month costs, heroes and employees together.
 *
 * Payroll is set one person at a time and payslips are generated one person at
 * a time, so the only way to know what a month came to was to open everybody
 * and add it up. The figure exists — it is the sum of the month's payslips —
 * and this is the screen that says it.
 *
 * The count of payslips is shown as loudly as the total, because the two mean
 * nothing apart. A total over half the staff is not this month's wage bill,
 * and a page that showed it without saying so would be read as though it were.
 */
export function MonthSummaryTab() {
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const [month, setMonth] = useState(dayjs());

  const generateMutation = useMutation({
    mutationFn: () => generateMonthPayslips(month.month() + 1, month.year()),
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: ["payslips"] });
      if (result.failed.length > 0) {
        void message.warning(
          `Generated ${result.generated}. ${result.failed.length} could not be done: ` +
            result.failed.slice(0, 3).map((row) => row.name).join(", "),
        );
      } else {
        void message.success(`Generated ${result.generated} payslips`);
      }
    },
    onError: () => void message.error("Could not generate this month's payslips"),
  });

  const { data: payslips = [], isLoading } = useQuery({
    queryKey: ["payslips", "month", month.year(), month.month() + 1],
    // No subjectType and no subjectId: everybody's, for this month.
    queryFn: () => listPayslips({ year: month.year(), month: month.month() + 1 }),
  });

  const { data: employees = [] } = useQuery({
    queryKey: ["payroll-employees"],
    queryFn: listPayrollEmployees,
  });
  const { data: heroes = [] } = useQuery({
    queryKey: ["payroll-heroes"],
    queryFn: () => listPayrollHeroes(),
  });

  const { rows, heroTotal, employeeTotal, missing } = useMemo(() => {
    // Payslips carry the subject's id and type, not their name, so the name
    // comes from the lists the other tabs already load.
    const nameOf = (type: PayrollSubjectType, id: number) => {
      const source: PayrollSubjectRow[] = type === "HERO" ? heroes : employees;
      return source.find((person) => person.id === id)?.name ?? `#${id}`;
    };

    const built: Row[] = payslips.map((slip: Payslip) => ({
      key: `${slip.subjectType}-${slip.subjectId}`,
      name: nameOf(slip.subjectType, slip.subjectId),
      type: slip.subjectType,
      basicSalary: Number(slip.basicSalary),
      allowancesTotal: Number(slip.allowancesTotal),
      deductionsTotal: Number(slip.deductionsTotal),
      netSalary: Number(slip.netSalary),
    }));

    const sum = (type: PayrollSubjectType) =>
      built.filter((row) => row.type === type).reduce((acc, row) => acc + row.netSalary, 0);

    // Who is on payroll but has no payslip for this month.
    //
    // An employee needs a salary set. A hero needs a salary or a commission
    // arrangement — a commission hero earns from the jobs they did and has a
    // payslip worth making with no monthly figure against them, and leaving
    // them out here hid exactly the people whose pay was going unrecorded.
    const paid = new Set(built.map((row) => row.key));
    const onPayroll = [
      ...heroes
        .filter((person) => (person.monthlySalary ?? 0) > 0 || person.earningsType === "COMMISSION")
        .map((person) => ({ ...person, type: "HERO" as const })),
      ...employees
        .filter((person) => (person.monthlySalary ?? 0) > 0)
        .map((person) => ({ ...person, type: "EMPLOYEE" as const })),
    ];

    return {
      rows: built,
      heroTotal: sum("HERO"),
      employeeTotal: sum("EMPLOYEE"),
      missing: onPayroll.filter((person) => !paid.has(`${person.type}-${person.id}`)),
    };
  }, [payslips, heroes, employees]);

  const total = heroTotal + employeeTotal;

  return (
    <Space direction="vertical" size={16} style={{ width: "100%" }}>
      <Space align="center">
        <Text type="secondary">Month</Text>
        <DatePicker
          picker="month"
          value={month}
          onChange={(picked) => picked && setMonth(picked)}
          allowClear={false}
          // A month that has not happened has no payslips to sum.
          disabledDate={(d) => d.isAfter(dayjs(), "month")}
        />
        {/* Re-running is how an attendance correction reaches the payslip, so
            this stays available after the month has been generated rather than
            disappearing once the warning above does. */}
        <Button
          onClick={() => generateMutation.mutate()}
          loading={generateMutation.isPending}
        >
          {missing.length > 0
            ? `Generate ${missing.length} missing`
            : "Regenerate this month"}
        </Button>
      </Space>

      <Space size={16} wrap>
        <Card size="small" style={{ minWidth: 220 }}>
          <Text type="secondary">Total for {month.format("MMMM YYYY")}</Text>
          <Title level={3} style={{ margin: "4px 0 0" }}>{money(total)}</Title>
        </Card>
        <Card size="small" style={{ minWidth: 180 }}>
          <Text type="secondary">Heroes</Text>
          <Title level={4} style={{ margin: "4px 0 0" }}>{money(heroTotal)}</Title>
        </Card>
        <Card size="small" style={{ minWidth: 180 }}>
          <Text type="secondary">Employees</Text>
          <Title level={4} style={{ margin: "4px 0 0" }}>{money(employeeTotal)}</Title>
        </Card>
      </Space>

      {missing.length > 0 && (
        <Alert
          type="warning"
          showIcon
          message={`${missing.length} on payroll have no payslip for ${month.format("MMMM YYYY")}`}
          description={
            <>
              <div style={{ marginBottom: 6 }}>
                The total above is {rows.length} payslip{rows.length === 1 ? "" : "s"} and does not
                include them. Generate the rest with the button beside the month.
              </div>
              <Text type="secondary" style={{ fontSize: 12 }}>
                {missing.slice(0, 12).map((person) => person.name ?? `#${person.id}`).join(", ")}
                {missing.length > 12 ? ` and ${missing.length - 12} more` : ""}
              </Text>
            </>
          }
        />
      )}

      <Table<Row>
        rowKey="key"
        size="small"
        loading={isLoading}
        dataSource={rows}
        pagination={false}
        locale={{ emptyText: `No payslips generated for ${month.format("MMMM YYYY")} yet` }}
        columns={[
          {
            title: "Name",
            dataIndex: "name",
            render: (name: string, row) => (
              <Space>
                {name}
                <Tag color={row.type === "HERO" ? "blue" : "purple"}>
                  {row.type === "HERO" ? "Hero" : "Employee"}
                </Tag>
              </Space>
            ),
          },
          { title: "Basic", dataIndex: "basicSalary", align: "right", render: money },
          { title: "Allowances", dataIndex: "allowancesTotal", align: "right", render: money },
          { title: "Deductions", dataIndex: "deductionsTotal", align: "right", render: money },
          {
            title: "Net",
            dataIndex: "netSalary",
            align: "right",
            render: (value: number) => <Text strong>{money(value)}</Text>,
          },
        ]}
        summary={() =>
          rows.length > 0 ? (
            <Table.Summary.Row>
              <Table.Summary.Cell index={0}><Text strong>Total</Text></Table.Summary.Cell>
              <Table.Summary.Cell index={1} align="right" />
              <Table.Summary.Cell index={2} align="right" />
              <Table.Summary.Cell index={3} align="right" />
              <Table.Summary.Cell index={4} align="right">
                <Text strong>{money(total)}</Text>
              </Table.Summary.Cell>
            </Table.Summary.Row>
          ) : null
        }
      />
    </Space>
  );
}
