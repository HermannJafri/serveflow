"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, Col, Row, Select } from "antd";
import { getTasksReport } from "../services/reports-service";
import { OutcomeDonut, SERIES_COLORS, TrendLineChart } from "./report-charts";
import { KpiTiles, formatCount } from "./report-kpis";
import { ReportShell, defaultRange, type DateRangeValue } from "./report-shell";

const { Option } = Select;

/** LegacyTaskStatus enum values. */
const TASK_STATUSES = ["COMPLETED", "CONFIRMED", "IN_PROGRESS", "FAILED", "CANCELLED", "UNKNOWN"];
/** Old `tasks.trans_type`: ST = single task, SU = subscription. */
const TASK_TYPES = ["ST", "SU"];
/** Old `tasks.su_type` outcome codes, preserved verbatim on import. */
const OUTCOMES = ["GEN", "SH", "SHI", "INT"];

export function TasksReportView() {
  const [range, setRange] = useState<DateRangeValue>(defaultRange);
  const [status, setStatus] = useState<string | undefined>();
  const [taskType, setTaskType] = useState<string | undefined>();
  const [outcome, setOutcome] = useState<string | undefined>();

  const dateFrom = range[0].format("YYYY-MM-DD");
  const dateTo = range[1].format("YYYY-MM-DD");

  const { data, isFetching } = useQuery({
    queryKey: ["reports-tasks", dateFrom, dateTo, status, taskType, outcome],
    queryFn: () => getTasksReport({ dateFrom, dateTo, status, taskType, outcome }),
  });

  const clear = () => {
    setStatus(undefined);
    setTaskType(undefined);
    setOutcome(undefined);
    setRange(defaultRange());
  };

  return (
    <ReportShell
      title="Tasks Report"
      kind="tasks"
      exportParams={{ status, taskType, outcome }}
      range={range}
      onRangeChange={setRange}
      onClear={clear}
      loading={isFetching}
      granularityNote={data ? `grouped by ${data.granularity}` : undefined}
      filters={
        <>
          <Select allowClear placeholder="All statuses" style={{ width: 170 }} value={status} onChange={setStatus}>
            {TASK_STATUSES.map((s) => <Option key={s} value={s}>{s}</Option>)}
          </Select>
          <Select allowClear placeholder="All task types" style={{ width: 150 }} value={taskType} onChange={setTaskType}>
            {TASK_TYPES.map((t) => <Option key={t} value={t}>{t}</Option>)}
          </Select>
          <Select allowClear placeholder="All outcomes" style={{ width: 150 }} value={outcome} onChange={setOutcome}>
            {OUTCOMES.map((o) => <Option key={o} value={o}>{o}</Option>)}
          </Select>
        </>
      }
    >
      <Card size="small" style={{ marginBottom: 16 }}>
        {data && (
          <KpiTiles
            items={[
              { label: "Total", value: formatCount(data.outcome.TOTAL), color: "navy" },
              { label: "Done", value: formatCount(data.outcome.COMPLETED), color: "green" },
              { label: "Failed", value: formatCount(data.outcome.FAILED), color: "info" },
              { label: "Cancelled", value: formatCount(data.outcome.CANCELLED), color: "red" },
            ]}
          />
        )}
      </Card>

      <Row gutter={[16, 16]}>
        <Col xs={24} xl={14}>
          <Card title="Tasks Over Time" size="small">
            <TrendLineChart data={data?.series ?? []} lines={[{ dataKey: "count", name: "Tasks", color: SERIES_COLORS.count }]} />
          </Card>
        </Col>
        <Col xs={24} xl={10}>
          <Card title="Tasks Outcome" size="small">
            {data && <OutcomeDonut outcome={data.outcome} height={300} />}
          </Card>
        </Col>
      </Row>
    </ReportShell>
  );
}
