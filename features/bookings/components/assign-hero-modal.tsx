"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { DataTable } from "@/components/shared/data-table";
import { Alert, App, Avatar, Badge, Button, Checkbox, Modal, Spin, Typography , Tooltip } from "antd";
import { UserOutlined } from "@ant-design/icons";
import { assignHeroToBooking, getEligibleHeroes } from "../services/bookings-service";
import type { EligibleHero } from "../types";

const { Text } = Typography;

interface Props {
  bookingId: number;
  bookingNo: string;
  open: boolean;
  onClose: () => void;
}

export function AssignHeroModal({ bookingId, bookingNo, open, onClose }: Props) {
  const { message } = App.useApp();
  const queryClient = useQueryClient();

  const { data: eligible, isLoading } = useQuery({
    queryKey: ["eligible-heroes", bookingId],
    queryFn: () => getEligibleHeroes(bookingId),
    enabled: open,
  });
  const heroes = useMemo(() => eligible?.heroes ?? [], [eligible]);
  const requiredWorkers = eligible?.requiredWorkers ?? 1;

  // The list used to hold every qualified hero, including the ones whose
  // Assign button is disabled — off shift, or missing the skill. Assignment
  // refuses those whatever the booking's date, so they were rows that could
  // never be acted on, pushing the ones that could below the fold.
  //
  // They are still reachable, because "nobody is on shift" is worth seeing
  // rather than being shown an empty modal.
  const [showBlocked, setShowBlocked] = useState(false);
  const [sendNow, setSendNow] = useState(false);
  const assignable = heroes.filter((hero) => hero.blockedReason == null);
  const blocked = heroes.filter((hero) => hero.blockedReason != null);
  const rows = showBlocked ? heroes : assignable;

  const assignMutation = useMutation({
    mutationFn: (heroId: number) => assignHeroToBooking(bookingId, heroId, sendNow),
    onSuccess: () => {
      void message.success(
        sendNow
          ? "Hero assigned — it is in their app now"
          : "Hero assigned — it reaches their app shortly before the slot",
      );
      void queryClient.invalidateQueries({ queryKey: ["bookings"] });
      onClose();
    },
    // The server says exactly why it refused — the hero is off duty, lacks
    // the skill, already has a job in this slot. Swallowing that left an
    // operator staring at "Failed to assign hero" with nothing to act on.
    onError: (err: unknown) => {
      const reason = (err as { response?: { data?: { message?: string } } })
        ?.response?.data?.message;
      void message.error(reason ?? "Failed to assign hero");
    },
  });

  const columns = [
    {
      title: "Hero",
      key: "hero",
      render: (_: unknown, h: EligibleHero) => (
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <Avatar src={h.profilePhotoUrl} icon={<UserOutlined />} />
          <div>
            <div style={{ fontWeight: 600 }}>{h.name ?? "—"}</div>
            <Text type="secondary" style={{ fontSize: 12 }}>{h.phone}</Text>
          </div>
        </div>
      ),
    },
    {
      // Everyone qualified is listed, so that a job dated later can be
      // rostered. This column is how an operator tells who is actually on the
      // floor right now from who is simply able to do the work.
      title: "On shift",
      key: "onShiftNow",
      render: (_: unknown, h: EligibleHero) => (
        <div>
          {h.onShiftNow ? (
            <Badge status="success" text="Working now" />
          ) : (
            <Badge status="default" text={h.dutyStatus === "ONLINE" ? "Online, off shift" : "Not on shift"} />
          )}
          {h.shiftCoversBooking === false && (
            <Tooltip title="This hero's shift does not cover the booking's hours. You can still assign them, but no helper on that shift will be addable to this booking afterwards.">
              <div>
                <Badge status="warning" text="Shift ends before this job" />
              </div>
            </Tooltip>
          )}
        </div>
      ),
    },
    {
      title: "City / Hub",
      key: "location",
      render: (_: unknown, h: EligibleHero) => (
        <Text type="secondary" style={{ fontSize: 12 }}>
          {h.city?.name} {h.hub ? `· ${h.hub.name}` : ""}
        </Text>
      ),
    },
    {
      title: "Distance",
      key: "distance",
      render: (_: unknown, h: EligibleHero) => {
        if (h.distanceMeters == null) return <Text type="secondary">—</Text>;
        const km = h.distanceMeters / 1000;
        return (
          <Text style={{ fontSize: 12 }}>
            {km < 1 ? `${Math.round(h.distanceMeters)} m` : `${km.toFixed(1)} km`}
            {h.locationConfidence === "LOW" && (
              <Text type="secondary" style={{ fontSize: 11 }}> (approx.)</Text>
            )}
          </Text>
        );
      },
    },
    {
      title: "Skills",
      key: "skills",
      // A hero with twenty skills used to push Rating and Assign off the
      // screen. One line here, the whole list on hover. showTitle is off so
      // the browser's own tooltip does not fight ours.
      width: 220,
      ellipsis: { showTitle: false } as const,
      render: (_: unknown, h: EligibleHero) => {
        const names = h.skills.map((s) => s.service.name);
        if (names.length === 0) return <Text style={{ fontSize: 12 }}>—</Text>;
        const label = names.join(", ");
        return (
          <Tooltip title={label}>
            <Text style={{ fontSize: 12 }}>{label}</Text>
          </Tooltip>
        );
      },
    },
    {
      title: "Rating",
      dataIndex: "rating",
      key: "rating",
      render: (r: number | string) => `⭐ ${Number(r).toFixed(1)}`,
    },
    {
      title: "",
      key: "action",
      render: (_: unknown, h: EligibleHero) => {
        // Everyone qualified is listed so a job dated later can be rostered,
        // but assignment itself still refuses a hero who is off shift or
        // without the skill. Say that here, before the click.
        const blocked =
          h.blockedReason === "HERO_SKILL_MISMATCH"
            ? "This hero does not have the skill this booking needs"
            : h.blockedReason === "HERO_NOT_ON_DUTY"
              ? "This hero is not clocked in and on shift right now"
              : null;
        const button = (
          <Button
            type="primary"
            size="small"
            disabled={blocked != null}
            loading={assignMutation.isPending && assignMutation.variables === h.id}
            onClick={() => assignMutation.mutate(h.id)}
          >
            Assign
          </Button>
        );
        // A disabled button swallows pointer events, so the tooltip needs
        // something around it that still receives them.
        return blocked ? (
          <Tooltip title={blocked}>
            <span>{button}</span>
          </Tooltip>
        ) : (
          button
        );
      },
    },
  ];

  return (
    <Modal
      title={`Assign Hero — ${bookingNo}`}
      open={open}
      onCancel={onClose}
      footer={null}
      width={900}
    >
      {isLoading ? (
        <div style={{ textAlign: "center", padding: 40 }}><Spin /></div>
      ) : heroes.length === 0 ? (
        <div style={{ padding: 24 }}>
          <div style={{ fontSize: 16, fontWeight: 500, marginBottom: 12 }}>
            No eligible heroes found
          </div>
          <Text type="secondary">
            A hero appears here only when <b>all</b> of these are true:
          </Text>
          <ul style={{ marginTop: 8, color: "var(--jf-text-secondary)", paddingLeft: 20 }}>
            <li>Hero is in the <b>same city</b> as the booking</li>
            <li>Hero status is <b>VERIFIED</b> (not Incomplete/Pending)</li>
            <li>Hero is <b>not blacklisted</b></li>
            <li>Hero has a <b>skill matching the booking&apos;s service category</b></li>
          </ul>
          <Text type="secondary" style={{ display: "block", marginTop: 12 }}>
            Check the Heroes page — verify the hero and add the matching service skill, then retry.
          </Text>
        </div>
      ) : (
        <>
          {/* What the job asks for, against what is actually there. Without it
              an operator assigning one hero to a two-worker job found out from
              the work not getting done. */}
          <Alert
            type={assignable.length >= requiredWorkers ? "info" : "warning"}
            showIcon
            style={{ marginBottom: 12 }}
            message={
              <Text>
                This booking needs <b>{requiredWorkers}</b> hero{requiredWorkers === 1 ? "" : "es"}
                {" · "}
                <b>{assignable.length}</b> available now
                {blocked.length > 0 ? ` (${blocked.length} off shift or without the skill)` : ""}
              </Text>
            }
            description={
              assignable.length >= requiredWorkers
                ? undefined
                : requiredWorkers > 1
                  ? "Assign who you can — the rest of the team can be added when more heroes come on shift. The job will not start until the team is complete."
                  : "Nobody can take this booking at the moment."
            }
          />

          {/* Assigning is not the same as telling. By default the hero is told
              near the slot, with room to travel, answer and be replaced —
              otherwise a job on Friday sits in their list all week and today's
              work is harder to find. This is the exception, and it is the
              common one when a customer rings wanting somebody today. */}
          <div style={{ marginBottom: 12 }}>
            <Checkbox checked={sendNow} onChange={(e) => setSendNow(e.target.checked)}>
              Send to the hero now
            </Checkbox>
            <Text type="secondary" style={{ fontSize: 12, display: "block", marginTop: 2 }}>
              {sendNow
                ? "It appears in their app straight away."
                : "Otherwise it appears shortly before the slot, with time to travel and accept."}
            </Text>
          </div>

          {blocked.length > 0 ? (
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
              <Checkbox checked={showBlocked} onChange={(e) => setShowBlocked(e.target.checked)}>
                Also show heroes who cannot be assigned now
              </Checkbox>
              <Text type="secondary" style={{ fontSize: 12 }}>
                {blocked.length} off shift or without the skill
              </Text>
            </div>
          ) : null}

          {rows.length === 0 ? (
            <div style={{ padding: 24 }}>
              <div style={{ fontSize: 16, fontWeight: 500, marginBottom: 8 }}>
                No hero can take this booking right now
              </div>
              <Text type="secondary">
                {blocked.length} qualified {blocked.length === 1 ? "hero is" : "heroes are"} off shift or
                missing the skill this booking needs. Tick the box above to see them, or get one on shift
                and reopen this.
              </Text>
            </div>
          ) : (
            <DataTable
              // Opts out of the shared sideways scroll on purpose. With
              // x: "max-content" every column keeps its natural width, so the one
              // long Skills cell made the whole table wider than the modal and an
              // operator had to scroll right to reach the Assign button. Dropping
              // it lets the columns share the width they have, and Skills clips.
              scroll={{ x: undefined, y: "calc(100vh - 320px)" }}
              rowKey="id"
              dataSource={rows}
              columns={columns}
              pagination={false}
              size="small"
            />
          )}
        </>
      )}
    </Modal>
  );
}
