"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, App, Button, Card, Collapse, Popconfirm, Space, Tag, Typography } from "antd";
import { PauseCircleOutlined, PlayCircleOutlined, SendOutlined, ThunderboltOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { useAccess } from "@/features/access/hooks/use-access";
import { getApiErrorMessage } from "@/lib/utils/errors";
import {
  getBookingDispatch,
  getDispatchEngineStatus,
  previewBookingDispatch,
  runDispatchAction,
} from "../services/bookings-service";
import type { Booking, BookingDispatch } from "../types";

const { Text } = Typography;

const OFFER_STATUS: Record<string, { label: string; color: string }> = {
  PENDING: { label: "Ringing", color: "processing" },
  DELIVERED: { label: "Ringing", color: "processing" },
  ACCEPTED: { label: "Accepted", color: "success" },
  REJECTED: { label: "Declined", color: "error" },
  EXPIRED: { label: "No answer", color: "warning" },
  CANCELLED: { label: "Withdrawn", color: "default" },
  FAILED: { label: "Failed", color: "error" },
};

const STOP_REASONS: Record<string, string> = {
  NO_HERO_IN_TIME: "No hero could be found before the slot. Assign it by hand.",
  MANUAL_INTERVENTION: "Stopped by the office.",
  NO_ELIGIBLE_HERO: "The old dispatcher gave up on it.",
};

const clock = (value?: string | Date | null) => (value ? dayjs(value).format("DD MMM, h:mm A") : "—");

/** One line on what automatic assignment is doing with this booking right now. */
function statusLine(dispatch: BookingDispatch | undefined, releaseAt?: string, dueNow?: boolean): { text: string; tone: "info" | "success" | "warning" | "error" } {
  if (!dispatch) {
    return releaseAt
      ? { text: `Will be offered to the nearest free hero around ${clock(releaseAt)}.`, tone: "info" }
      : { text: "Not picked up yet. It will be within a minute.", tone: "info" };
  }
  const ringing = dispatch.attempts?.filter((a) => (a.status === "PENDING" || a.status === "DELIVERED") && dayjs(a.offerExpiresAt).isAfter(dayjs()));
  if (ringing?.length) {
    const names = ringing.map((a) => a.hero?.name ?? `Hero #${a.heroId}`).join(", ");
    return { text: `Ringing on ${names} — waiting for an answer until ${dayjs(ringing[0].offerExpiresAt).format("h:mm:ss A")}.`, tone: "info" };
  }
  switch (dispatch.dispatchState) {
    case "ESCALATED":
      return { text: STOP_REASONS[dispatch.failureCode ?? ""] ?? "Stopped. Assign it by hand, or resume.", tone: "error" };
    case "TEAM_INCOMPLETE":
      // Helpers are not rung automatically; the lead adds them from the app.
      return { text: "Lead hero accepted. They add the rest of the team from their app.", tone: "info" };
    case "HERO_ACCEPTED":
    case "TEAM_READY":
      return { text: "Accepted.", tone: "success" };
    default:
      if (dispatch.failureCode === "NO_FREE_HERO") {
        return { text: "Due now, but no hero is free. Trying again every minute.", tone: "warning" };
      }
      if (dispatch.failureCode === "CUSTOMER_LOCATION_MISSING") {
        return { text: "No map pin on this booking, so travel time cannot be worked out. Add the location.", tone: "error" };
      }
      if (dueNow) return { text: "Due now: offering to the nearest free hero.", tone: "info" };
      return { text: `Will be offered to the nearest free hero at ${clock(releaseAt ?? dispatch.dispatchReleaseAt)}.`, tone: "info" };
  }
}

/**
 * Automatic assignment for one booking: what it is doing, who is next in line
 * and why the others are not, and the office's controls over it.
 */
export function AutoAssignCard({ booking }: { booking: Booking }) {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const { isSuperAdmin } = useAccess();
  const waiting = booking.status === "PENDING_ASSIGNMENT";
  const teamShort = booking.status === "ACCEPTED" && booking.dispatch?.dispatchState === "TEAM_INCOMPLETE";
  const show = (waiting || teamShort) && booking.creationSource !== "LEGACY_IMPORT";

  const engine = useQuery({ queryKey: ["dispatch-engine-status"], queryFn: getDispatchEngineStatus, enabled: show, staleTime: 30_000 });
  const dispatch = useQuery({
    queryKey: ["booking-dispatch", booking.id],
    queryFn: () => getBookingDispatch(booking.id).catch(() => undefined),
    enabled: show,
    refetchInterval: 15_000,
  });
  const preview = useQuery({
    queryKey: ["booking-dispatch-preview", booking.id],
    queryFn: () => previewBookingDispatch(booking.id),
    enabled: show && waiting,
    refetchInterval: 30_000,
  });

  const action = useMutation({
    mutationFn: (input: { action: "dispatch-now" | "escalate" | "recalculate"; reason?: string }) =>
      runDispatchAction(booking.id, input.action, input.reason),
    onSuccess: (_data, input) => {
      void message.success(input.action === "dispatch-now" ? "Offering it now" : input.action === "escalate" ? "Automatic assignment stopped for this booking" : "Automatic assignment resumed");
      setTimeout(() => {
        void qc.invalidateQueries({ queryKey: ["booking-dispatch", booking.id] });
        void qc.invalidateQueries({ queryKey: ["booking-dispatch-preview", booking.id] });
        void qc.invalidateQueries({ queryKey: ["booking", booking.id] });
      }, 2500);
    },
    onError: (err) => void message.error(getApiErrorMessage(err, "Could not do that")),
  });

  if (!show) return null;
  const enabled = engine.data?.settings.enabled ?? true;
  const d = dispatch.data;
  const p = preview.data;
  const stopped = d?.dispatchState === "ESCALATED";
  const line = statusLine(d, p?.releaseAt, p?.dueNow);
  // Offer now / Stop / Resume are super admin only, like the booking's other
  // manual handlers. Everyone else still sees what assignment is doing.
  // Nothing left to steer once the lead has it: the team is theirs to build.
  const canControl = isSuperAdmin && enabled && !teamShort;
  const reasons = Object.entries((p?.excluded ?? []).reduce<Record<string, string[]>>((acc, row) => {
    (acc[row.reason] ??= []).push(row.name ?? `#${row.heroId}`);
    return acc;
  }, {}));
  const recent = [...(d?.attempts ?? [])].reverse().slice(0, 5);

  return (
    <Card
      size="small"
      title={<span><ThunderboltOutlined /> Automatic assignment</span>}
      extra={
        canControl ? (
          <Space size={6} wrap>
            {stopped ? (
              <>
                {/* Both work after the slot has started: the office has taken the booking back. */}
                <Button size="small" icon={<PlayCircleOutlined />} loading={action.isPending} onClick={() => action.mutate({ action: "recalculate" })}>
                  Resume
                </Button>
                {waiting ? (
                  <Popconfirm
                    title="Offer this booking now?"
                    description="It goes to the nearest free team lead straight away, even if the slot has already started."
                    onConfirm={() => action.mutate({ action: "dispatch-now", reason: "Offered now from the booking drawer" })}
                  >
                    <Button size="small" type="primary" icon={<SendOutlined />} loading={action.isPending}>Offer now</Button>
                  </Popconfirm>
                ) : null}
              </>
            ) : (
              <>
                {waiting ? (
                  <Popconfirm
                    title="Offer this booking now?"
                    description="It goes to the nearest free hero straight away, without waiting for its time."
                    onConfirm={() => action.mutate({ action: "dispatch-now", reason: "Offered now from the booking drawer" })}
                  >
                    <Button size="small" type="primary" icon={<SendOutlined />} loading={action.isPending}>Offer now</Button>
                  </Popconfirm>
                ) : null}
                <Popconfirm
                  title="Stop automatic assignment for this booking?"
                  description="Any offer ringing is withdrawn. Assign it by hand."
                  onConfirm={() => action.mutate({ action: "escalate", reason: "Stopped from the booking drawer" })}
                >
                  <Button size="small" icon={<PauseCircleOutlined />} loading={action.isPending}>Stop</Button>
                </Popconfirm>
              </>
            )}
          </Space>
        ) : null
      }
    >
      {!enabled ? (
        <Alert type="warning" showIcon message="Automatic assignment is switched off" description="A super admin can turn it back on in Settings → Booking. Assign this booking by hand." />
      ) : (
        <>
          <Alert type={line.tone} showIcon message={line.text} style={{ marginBottom: 10 }} />
          {p?.problem ? <Alert type="error" showIcon message={p.problem} style={{ marginBottom: 10 }} /> : null}
          {waiting && p && !p.problem ? (
            <div style={{ marginBottom: 8 }}>
              <Text strong>Next in line</Text>
              <Text type="secondary"> · {p.onDutyHeroes ?? 0} on duty now</Text>
              {(p.candidates ?? []).length === 0 ? (
                <div><Text type="secondary">Nobody free right now. Heroes come into the running as they punch in or finish a job.</Text></div>
              ) : (
                <ol style={{ margin: "6px 0 0", paddingLeft: 20 }}>
                  {(p.candidates ?? []).slice(0, 5).map((c) => (
                    <li key={c.heroId}>
                      {c.name ?? `Hero #${c.heroId}`} <Text type="secondary">· about {c.travelMinutes} min away · {c.jobsToday} job{c.jobsToday === 1 ? "" : "s"} today</Text>
                    </li>
                  ))}
                </ol>
              )}
              {reasons.length > 0 ? (
                <Collapse
                  ghost
                  size="small"
                  style={{ marginTop: 4 }}
                  items={[{
                    key: "why",
                    label: <Text type="secondary">Why the other on-duty heroes are not in line</Text>,
                    children: reasons.map(([reason, names]) => (
                      <div key={reason} style={{ marginBottom: 4 }}>
                        <Text>{reason}:</Text> <Text type="secondary">{names.join(", ")}</Text>
                      </div>
                    )),
                  }]}
                />
              ) : null}
            </div>
          ) : null}
          {recent.length > 0 ? (
            <div>
              <Text strong>Offers so far</Text>
              {recent.map((a) => (
                <div key={a.id} style={{ display: "flex", justifyContent: "space-between", gap: 8, padding: "4px 0" }}>
                  <span>
                    {a.hero?.name ?? `Hero #${a.heroId}`}
                    {a.role !== "PRIMARY" ? <Tag style={{ marginLeft: 6 }}>Helper</Tag> : null}
                    {a.etaSeconds ? <Text type="secondary"> · {Math.round(a.etaSeconds / 60)} min away</Text> : null}
                  </span>
                  <span>
                    <Tag color={OFFER_STATUS[a.status]?.color}>{OFFER_STATUS[a.status]?.label ?? a.status}</Tag>
                    <Text type="secondary">{dayjs(a.offerReleaseAt).format("h:mm A")}</Text>
                  </span>
                </div>
              ))}
            </div>
          ) : null}
        </>
      )}
    </Card>
  );
}
