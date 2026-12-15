"use client";

import { Alert, Card, Collapse, Empty, Progress, Skeleton, Tag, Typography } from "antd";
import dayjs from "dayjs";
import type { MyTimeOff } from "../services/hra-service";
import { LEAVE_TYPE_LABEL } from "./my-attendance-view";

const { Text } = Typography;

const WEEKDAY_LABEL: Record<string, string> = {
  SUN: "Sunday", MON: "Monday", TUE: "Tuesday", WED: "Wednesday", THU: "Thursday", FRI: "Friday", SAT: "Saturday",
};

/** One line of "how much is left": the figure, out of what, and a bar of what has gone. */
function Meter({ label, left, total, gone, goneWord }: { label: string; left: number; total: number; gone: number; goneWord: string }) {
  const pct = total > 0 ? Math.min(100, Math.round((gone / total) * 100)) : 0;
  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
        <Text strong>{label}</Text>
        <Text>
          <Text strong style={{ color: left > 0 ? "var(--jf-success)" : "var(--jf-text-muted)" }}>{left}</Text>
          <Text type="secondary"> left of {total}</Text>
        </Text>
      </div>
      <Progress percent={pct} showInfo={false} size="small" strokeColor="#2563eb" />
      <Text type="secondary" style={{ fontSize: 11 }}>{gone} {goneWord}</Text>
    </div>
  );
}

/**
 * My time off this financial year: leave, public holidays and weekly offs, each
 * as what is left of the total. Leave not taken by 31 March lapses.
 */
export function TimeOffCard({ data, loading, error }: { data?: MyTimeOff; loading: boolean; error: boolean }) {
  return (
    <Card size="small" title={`My time off${data ? ` · ${data.year.label}` : ""}`}>
      {error ? (
        <Alert type="error" showIcon message="Could not load your time off" />
      ) : loading || !data ? (
        <Skeleton active paragraph={{ rows: 5 }} />
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div>
            <Text type="secondary" style={{ fontSize: 11, letterSpacing: 0.6, textTransform: "uppercase" }}>Leave</Text>
            {data.leaves.length === 0 ? (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No leave quota set for you yet" />
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 6 }}>
                {data.leaves.map((leave) => (
                  <Meter
                    key={leave.type}
                    label={LEAVE_TYPE_LABEL[leave.type] ?? leave.type}
                    left={leave.remaining}
                    total={leave.allotted}
                    gone={leave.used}
                    goneWord="taken"
                  />
                ))}
                <Text type="secondary" style={{ fontSize: 11 }}>
                  Leave not taken by {dayjs(data.leaveExpiresOn).format("D MMM YYYY")} lapses; the new year starts afresh.
                </Text>
              </div>
            )}
          </div>

          <div>
            <Text type="secondary" style={{ fontSize: 11, letterSpacing: 0.6, textTransform: "uppercase" }}>Holidays</Text>
            <div style={{ marginTop: 6 }}>
              {data.holidays.total === 0 ? (
                <Text type="secondary">No holidays set for this year yet.</Text>
              ) : (
                <>
                  <Meter label="Public holidays" left={data.holidays.remaining} total={data.holidays.total} gone={data.holidays.passed} goneWord="gone by" />
                  <Collapse
                    ghost
                    size="small"
                    items={[{
                      key: "list",
                      label: <Text type="secondary" style={{ fontSize: 12 }}>See all {data.holidays.total} holidays</Text>,
                      children: (
                        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                          {data.holidays.list.map((holiday) => {
                            const past = dayjs(holiday.date).isBefore(dayjs(), "day");
                            return (
                              <div key={`${holiday.date}-${holiday.name}`} style={{ display: "flex", justifyContent: "space-between", gap: 8, opacity: past ? 0.55 : 1 }}>
                                <Text>{holiday.name}</Text>
                                <Text type="secondary">{dayjs(holiday.date).format("ddd, D MMM")}</Text>
                              </div>
                            );
                          })}
                        </div>
                      ),
                    }]}
                  />
                </>
              )}
            </div>
          </div>

          <div>
            <Text type="secondary" style={{ fontSize: 11, letterSpacing: 0.6, textTransform: "uppercase" }}>Weekly offs</Text>
            <div style={{ marginTop: 6 }}>
              {data.weeklyOffs.days.length === 0 ? (
                <Text type="secondary">No weekly off is set yet.</Text>
              ) : (
                <>
                  <Meter
                    label={data.weeklyOffs.days.map((day) => WEEKDAY_LABEL[day] ?? day).join(", ")}
                    left={data.weeklyOffs.remaining}
                    total={data.weeklyOffs.total}
                    gone={data.weeklyOffs.passed}
                    goneWord="gone by"
                  />
                  <Tag style={{ marginTop: 4 }}>Every week</Tag>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}
