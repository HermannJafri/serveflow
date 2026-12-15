"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { App, Button, Card, Select, Tag, Typography } from "antd";
import { CalendarOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { getApiErrorMessage } from "@/lib/utils/errors";
import {
  coverDayWithLeave, getLeaveLeft, type CoverLeaveType, type PayRunItem, type UnpaidDay,
} from "../services/payroll-hub-service";

const { Text } = Typography;

const TYPE_LABEL: Record<CoverLeaveType, string> = { CASUAL: "Casual", SICK: "Sick", PAID: "Paid", COMP_OFF: "Comp off" };
const WHAT_LABEL: Partial<Record<UnpaidDay["what"], string>> = {
  absent: "Absent",
  half: "Half day",
  "half absent": "Half not covered",
};

/**
 * A staff member's unpaid days in a draft run, each one coverable by their
 * leave: casual, sick, paid or comp off, with what is left of each. Covering
 * writes an approved leave for that day, which takes it off the balance, and
 * recalculates the person. Late days and unpaid leave are not offered.
 */
export function LopLeaveCard({ runId, item, onChanged }: { runId: number; item: PayRunItem; onChanged: () => void }) {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const days = (item.snapshot?.unpaidDays ?? []).filter((d) => WHAT_LABEL[d.what]);
  const [picked, setPicked] = useState<Record<string, CoverLeaveType>>({});
  const { data: left = [], isLoading } = useQuery({
    queryKey: ["pay-run-leave", runId, item.id],
    queryFn: () => getLeaveLeft(runId, item.id),
    enabled: days.length > 0,
  });
  const cover = useMutation({
    mutationFn: ({ day, type }: { day: string; type: CoverLeaveType }) => coverDayWithLeave(runId, item.id, day, type),
    onSuccess: (result, { day }) => {
      void message.success(`${dayjs(day).format("D MMM")}: ${result.days === 1 ? "1 day" : "half a day"} taken from leave and recalculated`);
      void qc.invalidateQueries({ queryKey: ["pay-run-leave", runId, item.id] });
      onChanged();
    },
    onError: (err) => void message.error(getApiErrorMessage(err, "Could not use leave for this day"), 6),
  });

  if (days.length === 0) return null;

  return (
    <Card
      size="small"
      style={{ marginTop: 16 }}
      title={<span><CalendarOutlined /> Use leave instead of loss of pay</span>}
    >
      <Text type="secondary" style={{ fontSize: 12, display: "block", marginBottom: 8 }}>
        The day is paid and taken off their leave balance for the year.
      </Text>
      {days.map((d) => {
        const type = picked[d.day];
        const enough = left.filter((b) => b.left >= d.share);
        return (
          <div
            key={`${d.day}-${d.what}`}
            style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", padding: "8px 0", borderTop: "1px solid var(--jf-border-subtle, rgba(0,0,0,0.06))" }}
          >
            <div style={{ minWidth: 140, flex: "1 1 140px" }}>
              <Text strong>{dayjs(d.day).format("ddd, D MMM")}</Text>{" "}
              <Tag style={{ marginInlineStart: 4 }}>{WHAT_LABEL[d.what]}</Tag>
              <Text type="secondary" style={{ fontSize: 12 }}>{d.share === 1 ? "1 day" : "½ day"}</Text>
            </div>
            <Select<CoverLeaveType>
              size="small"
              style={{ minWidth: 170 }}
              placeholder={isLoading ? "Loading leave…" : enough.length ? "Choose leave" : "No leave left"}
              disabled={isLoading || enough.length === 0}
              value={type}
              onChange={(v) => setPicked((p) => ({ ...p, [d.day]: v }))}
              options={left.map((b) => ({
                value: b.type,
                label: `${TYPE_LABEL[b.type]} · ${b.left} left`,
                disabled: b.left < d.share,
              }))}
            />
            <Button
              size="small"
              type="primary"
              disabled={!type}
              loading={cover.isPending && cover.variables?.day === d.day}
              onClick={() => type && cover.mutate({ day: d.day, type })}
            >
              Use leave
            </Button>
          </div>
        );
      })}
    </Card>
  );
}
