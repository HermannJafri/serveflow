"use client";

import { useQuery } from "@tanstack/react-query";
import { Alert, Space, Tag, Typography, theme } from "antd";
import { CheckCircleOutlined, ClockCircleOutlined, KeyOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { useAccess } from "@/features/access/hooks/use-access";
import { getBookingStartOtp } from "../services/bookings-service";
import type { Booking } from "../types";

const { Title, Text } = Typography;

/** While the hero is heading to the address or standing at it. */
const LIVE_STATUSES = new Set(["ASSIGNED", "ACCEPTED", "ON_THE_WAY", "ARRIVED"]);

/**
 * The start code for a booking the office made.
 *
 * The hero phones in once they reach the address, and whoever answers has to
 * find the code at once, so this sits at the top of the booking and says in
 * one line which of three moments it is: not there yet, there now (read this
 * out), or already started. The code is only ever shown in the middle one.
 */
export function StartOtpCard({ booking }: { booking: Booking }) {
  const { token } = theme.useToken();
  const { can } = useAccess();
  // The office can read the code out for any booking now, not only its own:
  // the hero rings in when the customer cannot produce it. The code still only
  // exists once they have arrived, and arrival is geofenced.
  const madeByOffice = booking.creationSource === "DASHBOARD";
  const allowed = can("bookings.start-otp");
  const live = LIVE_STATUSES.has(booking.status);

  const { data } = useQuery({
    queryKey: ["booking", booking.id, "start-otp"],
    queryFn: () => getBookingStartOtp(booking.id),
    enabled: allowed && Boolean(booking.assignedHero),
    // The booking socket refreshes this the moment the hero arrives; polling
    // only covers an event that went missing.
    refetchInterval: live ? 15_000 : false,
    refetchIntervalInBackground: false,
    staleTime: 0,
  });


  const heading = (
    <Title level={5} style={{ marginBottom: 12 }}>
      <KeyOutlined style={{ marginRight: 8 }} />
      Start OTP
    </Title>
  );

  if (!allowed) {
    return (
      <div>
        {heading}
        <Alert
          type="info"
          showIcon
          message="The hero calls the office for this booking's start code"
          description="You don't have permission to see it. Pass the call to someone who does."
        />
      </div>
    );
  }

  const heroName = data?.hero?.name ?? booking.assignedHero?.name ?? "The hero";

  let body: React.ReactNode;
  if (!booking.assignedHero) {
    body = (
      <Alert
        type="info"
        showIcon
        message="Assign a hero first"
        description="When they reach the address, the code they need to start appears here."
      />
    );
  } else if (!data) {
    body = <Text type="secondary">Loading…</Text>;
  } else if (data.state === "READY" && data.otp) {
    body = (
      <div
        style={{
          border: `1px solid ${token.colorPrimaryBorder}`,
          background: token.colorPrimaryBg,
          borderRadius: 12,
          padding: "14px 18px",
        }}
      >
        <Space align="center" size={16} wrap>
          <Text
            copyable={{ text: data.otp, tooltips: ["Copy code", "Copied"] }}
            style={{
              fontSize: 34,
              fontWeight: 700,
              letterSpacing: 10,
              fontVariantNumeric: "tabular-nums",
              fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
            }}
          >
            {data.otp}
          </Text>
          <Tag color="processing">Hero is at the address</Tag>
        </Space>
        <div style={{ marginTop: 6 }}>
          <Text>
            Read this to <Text strong>{heroName}</Text> when they call.
          </Text>
          {data.arrivedAt && (
            <Text type="secondary"> They reached the address at {dayjs(data.arrivedAt).format("h:mm A")}.</Text>
          )}
        </div>
        <Text type="secondary" style={{ fontSize: 12 }}>
          Give it only to the assigned hero — the code starts the job.
          {!madeByOffice && " The customer was sent this same code; read it out if they cannot find it."}
        </Text>
      </div>
    );
  } else if (data.state === "USED") {
    body = (
      <Alert
        type="success"
        showIcon
        icon={<CheckCircleOutlined />}
        message="Work has started"
        description={data.verifiedAt ? `${heroName} entered the code at ${dayjs(data.verifiedAt).format("DD MMM, h:mm A")}.` : undefined}
      />
    );
  } else if (live) {
    body = (
      <Alert
        type="info"
        showIcon
        icon={<ClockCircleOutlined />}
        message={`Waiting for ${heroName} to reach the address`}
        description="A code is made only once they are within 50 m of the booking's pin. It will appear here the moment they arrive."
      />
    );
  } else {
    body = <Text type="secondary">No start code — this booking is {booking.status.toLowerCase().replace(/_/g, " ")}.</Text>;
  }

  return (
    <div>
      {heading}
      {body}
    </div>
  );
}
