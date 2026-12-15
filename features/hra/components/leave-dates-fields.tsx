"use client";

import { DatePicker, Form, Segmented, Typography } from "antd";
import dayjs, { type Dayjs } from "dayjs";

const { Text } = Typography;

export interface LeaveDatesValues {
  duration: "FULL" | "HALF";
  range?: [Dayjs, Dayjs];
  date?: Dayjs;
}

/** What the form's dates become in a leave request. Half a day is one date. */
export function leaveDatesPayload(values: LeaveDatesValues) {
  if (values.duration === "HALF" && values.date) {
    const day = values.date.format("YYYY-MM-DD");
    return { fromDate: day, toDate: day, isHalfDay: true };
  }
  const [from, to] = values.range!;
  return { fromDate: from.format("YYYY-MM-DD"), toDate: to.format("YYYY-MM-DD"), isHalfDay: false };
}

/**
 * Full days or half a day, and the dates for it. Used by every form that asks
 * for staff leave (My Attendance, Staff Leaves). Give the form
 * `initialValues={{ duration: "FULL" }}`.
 */
export function LeaveDatesFields() {
  const form = Form.useFormInstance();
  const duration = Form.useWatch("duration", form) as LeaveDatesValues["duration"] | undefined;
  const range = Form.useWatch("range", form) as LeaveDatesValues["range"];
  const half = duration === "HALF";
  const days = range?.[0] && range?.[1] ? range[1].startOf("day").diff(range[0].startOf("day"), "day") + 1 : null;

  return (
    <>
      <Form.Item name="duration" label="Duration">
        <Segmented
          block
          options={[
            { label: "Full day(s)", value: "FULL" },
            { label: "Half day", value: "HALF" },
          ]}
        />
      </Form.Item>
      {half ? (
        <Form.Item
          name="date"
          label="Date"
          rules={[{ required: true, message: "Choose the date" }]}
          extra="Counts as 0.5 day from your leave balance."
        >
          <DatePicker style={{ width: "100%" }} format="DD MMM YYYY" />
        </Form.Item>
      ) : (
        <Form.Item
          name="range"
          label="From – To"
          rules={[{ required: true, message: "Choose the dates" }]}
          extra={days ? <Text type="secondary">{days} day{days > 1 ? "s" : ""}</Text> : undefined}
        >
          <DatePicker.RangePicker style={{ width: "100%" }} format="DD MMM YYYY" />
        </Form.Item>
      )}
    </>
  );
}

/** "3 days", "1 day", "½ day" — how long a leave is. */
export function leaveLengthLabel(leave: { fromDate: string; toDate: string; isHalfDay?: boolean }) {
  if (leave.isHalfDay) return "½ day";
  const days = dayjs(leave.toDate).startOf("day").diff(dayjs(leave.fromDate).startOf("day"), "day") + 1;
  return `${days} day${days > 1 ? "s" : ""}`;
}
